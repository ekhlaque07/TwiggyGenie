
import dotenv from "dotenv";
import path from "node:path";
import dns from "node:dns";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import {
    Client,
    StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

dotenv.config({
    path: path.resolve(__dirname, "../.env")
});

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const mongoose = require("mongoose");
const Order = require("../src/models/Order");

const MCP_URL = "http://127.0.0.1:5001/mcp";

const {
    JWT_SECRET,
    MCP_TEST_USER_ID,
    MCP_OTHER_TEST_USER_ID
} = process.env;

if (!JWT_SECRET) throw new Error("JWT_SECRET is missing from .env");
if (!MCP_TEST_USER_ID) throw new Error("MCP_TEST_USER_ID is missing from .env");
if (!MCP_OTHER_TEST_USER_ID) {
    throw new Error("MCP_OTHER_TEST_USER_ID is missing from .env");
}

if (MCP_TEST_USER_ID === MCP_OTHER_TEST_USER_ID) {
    throw new Error("Both test user IDs must be different.");
}

function generateToken(userId) {
    const jwt = require("jsonwebtoken");

    return jwt.sign(
        { sub: userId },
        JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "1h",
            issuer: "twiggy-genie",
            audience: "twiggy-genie-api"
        }
    );
}

function parseToolResponse(result) {
    if (result?.structuredContent) {
        return result.structuredContent;
    }

    for (const item of result?.content ?? []) {
        if (item.type === "text") {
            try {
                return JSON.parse(item.text);
            } catch {
                // Continue checking other content.
            }
        }
    }

    return null;
}

function findConfirmationId(value) {
    if (!value || typeof value !== "object") return null;

    if (
        typeof value.confirmationId === "string" &&
        value.confirmationId.length > 0
    ) {
        return value.confirmationId;
    }

    for (const nestedValue of Object.values(value)) {
        const found = findConfirmationId(nestedValue);
        if (found) return found;
    }

    return null;
}

async function createAuthenticatedClient(userId, clientName) {
    const token = generateToken(userId);

    const client = new Client({
        name: clientName,
        version: "1.0.0"
    });

    const transport = new StreamableHTTPClientTransport(
        new URL(MCP_URL),
        {
            requestInit: {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        }
    );

    await client.connect(transport);

    return { client, transport };
}

async function main() {
    let clientA;
    let clientB;

    try {
        console.log("\n=== MCP Confirmation Isolation Test ===\n");

        await mongoose.connect(process.env.MONGODB_URI);
        console.log("PASS: MongoDB connected.");

        const userBOrderCountBefore = await Order.countDocuments({
            user: MCP_OTHER_TEST_USER_ID
        });

        console.log("\nConnecting as User A...");

        const connectionA = await createAuthenticatedClient(
            MCP_TEST_USER_ID,
            "twiggy-isolation-user-a"
        );

        clientA = connectionA.client;

        console.log("PASS: User A connected.");

        console.log("\nCreating preview for User A...");

        const previewResult = await clientA.callTool({
            name: "preview_order",
            arguments: {
                deliveryAddress: {
                    line1: "Test Address, MG Road",
                    line2: "Near Test Landmark",
                    city: "Bengaluru",
                    state: "Karnataka",
                    pincode: "560001",
                    phone: "9876543210"
                },
                paymentMethod: "cash"
            }
        });

        if (previewResult.isError) {
            throw new Error(
                "User A could not create a preview. Check User A's cart."
            );
        }

        const previewData = parseToolResponse(previewResult);
        const confirmationId = findConfirmationId(previewData);

        if (!confirmationId) {
            console.log("Preview response:", previewData);

            throw new Error(
                "No confirmationId was found in User A's preview response."
            );
        }

        console.log("PASS: User A received a confirmation ID.");

        console.log("\nConnecting as User B...");

        const connectionB = await createAuthenticatedClient(
            MCP_OTHER_TEST_USER_ID,
            "twiggy-isolation-user-b"
        );

        clientB = connectionB.client;

        console.log("PASS: User B connected.");

        console.log(
            "\nAttempting to place User A's confirmation as User B..."
        );

        const placementResult = await clientB.callTool({
            name: "place_order",
            arguments: {
                confirmationId
            }
        });

        const placementData = parseToolResponse(placementResult);

        const rejected =
            placementResult.isError === true ||
            placementData?.success === false ||
            placementData?.isError === true;

        if (!rejected) {
            console.log("Unexpected placement response:", placementData);

            throw new Error(
                "SECURITY FAILURE: User B was not rejected."
            );
        }

        console.log(
            "PASS: User B was rejected when using User A's confirmation."
        );

        const userBOrderCountAfter = await Order.countDocuments({
            user: MCP_OTHER_TEST_USER_ID
        });

        if (userBOrderCountAfter !== userBOrderCountBefore) {
            throw new Error(
                "SECURITY FAILURE: User B's order count changed during the test."
            );
        }

        console.log(
            "PASS: No order was created for User B."
        );

        console.log("\n========== TEST RESULT ==========");
        console.log("PASS: Both users authenticated.");
        console.log("PASS: User A generated a confirmation.");
        console.log("PASS: User B could not use User A's confirmation.");
        console.log("PASS: No order was created for User B.");
        console.log("\nConfirmation isolation test passed.");

    } finally {
        if (clientA) {
            await clientA.close().catch(() => {});
        }

        if (clientB) {
            await clientB.close().catch(() => {});
        }

        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    }
}

main().catch((error) => {
    console.error("\nTEST FAILED:");
    console.error(error.message);
    process.exitCode = 1;
});
