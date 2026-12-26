
import dotenv from "dotenv";
import path from "node:path";
import dns from "node:dns";
import crypto from "node:crypto";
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
const jwt = require("jsonwebtoken");
const Order = require("../src/models/Order");
const OrderConfirmation = require("../src/models/OrderConfirmation");
const Cart = require("../src/models/Cart");

const {
    JWT_SECRET,
    MONGODB_URI,
    MCP_OTHER_TEST_USER_ID
} = process.env;

const MCP_URL = "http://127.0.0.1:5001/mcp";

if (!JWT_SECRET || !MONGODB_URI || !MCP_OTHER_TEST_USER_ID) {
    throw new Error("Required environment variables are missing.");
}

const userId = new mongoose.Types.ObjectId(MCP_OTHER_TEST_USER_ID);

function printResponse(label, response) {
    console.log(`\n--- ${label} ---`);
    console.log(JSON.stringify(response, null, 2));
}

function parseResponse(response) {
    if (response?.structuredContent) {
        return response.structuredContent;
    }

    for (const item of response?.content ?? []) {
        if (item.type === "text") {
            try {
                return JSON.parse(item.text);
            } catch {
                return item.text;
            }
        }
    }

    return null;
}

function findConfirmationId(value) {
    if (!value || typeof value !== "object") return null;

    if (typeof value.confirmationId === "string") {
        return value.confirmationId;
    }

    for (const nested of Object.values(value)) {
        const found = findConfirmationId(nested);
        if (found) return found;
    }

    return null;
}

function getOrderId(response) {
    const parsed = parseResponse(response);
    return parsed?.orderId || parsed?.order?._id || null;
}

async function main() {
    let client;

    try {
        console.log("\n=== MCP Concurrent Idempotency Test ===");

        await mongoose.connect(MONGODB_URI);
        console.log("PASS: MongoDB connected.");

        const cart = await Cart.findOne({ user: userId });

        if (!cart || !cart.items?.length) {
            throw new Error("User B's cart is empty. Cannot run the test.");
        }

        console.log("PASS: User B has cart items.");

        const token = jwt.sign(
            { sub: MCP_OTHER_TEST_USER_ID },
            JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "1h",
                issuer: "twiggy-genie",
                audience: "twiggy-genie-api"
            }
        );

        client = new Client({
            name: "twiggy-concurrent-idempotency-test",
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
        console.log("PASS: MCP connected.");

        console.log("\n1. Creating a fresh order preview...");

        const previewResponse = await client.callTool({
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

        printResponse("PREVIEW RESPONSE", previewResponse);

        if (previewResponse.isError) {
            throw new Error("Preview creation failed.");
        }

        const confirmationId = findConfirmationId(
            parseResponse(previewResponse)
        );

        if (!confirmationId) {
            throw new Error("Confirmation ID was not returned.");
        }

        const tokenHash = crypto
            .createHash("sha256")
            .update(confirmationId)
            .digest("hex");

        const confirmation = await OrderConfirmation.findOne({
            tokenHash,
            user: userId,
            status: "pending"
        });

        if (!confirmation) {
            throw new Error("Fresh pending confirmation not found.");
        }

        const beforeCount = await Order.countDocuments({
            confirmation: confirmation._id,
            user: userId
        });

        if (beforeCount !== 0) {
            throw new Error("Unexpected order already exists for this confirmation.");
        }

        console.log("PASS: Fresh confirmation has no linked order.");

        console.log("\n2. Sending two simultaneous placement requests...");

        const results = await Promise.allSettled([
            client.callTool({
                name: "place_order",
                arguments: { confirmationId }
            }),
            client.callTool({
                name: "place_order",
                arguments: { confirmationId }
            })
        ]);

        results.forEach((result, index) => {
            printResponse(
                `CONCURRENT REQUEST ${index + 1}`,
                result.status === "fulfilled"
                    ? result.value
                    : { rejected: true, reason: String(result.reason) }
            );
        });

        console.log("\n3. Checking linked orders...");

        const ordersAfterConcurrentRequests = await Order.find({
            confirmation: confirmation._id,
            user: userId
        }).lean();

        printResponse(
            "ORDERS AFTER CONCURRENT REQUESTS",
            ordersAfterConcurrentRequests.map(order => ({
                id: order._id.toString(),
                orderNumber: order.orderNumber,
                status: order.status,
                totalAmount: order.totalAmount
            }))
        );

        if (ordersAfterConcurrentRequests.length !== 1) {
            throw new Error(
                `Expected exactly one order after concurrent requests; found ${ordersAfterConcurrentRequests.length}.`
            );
        }

        const originalOrderId =
            ordersAfterConcurrentRequests[0]._id.toString();

        console.log("PASS: Exactly one order was created.");

        console.log("\n4. Retrying the same confirmation ID...");

        const retryResponse = await client.callTool({
            name: "place_order",
            arguments: { confirmationId }
        });

        printResponse("RETRY RESPONSE", retryResponse);

        if (retryResponse.isError) {
            throw new Error("Idempotent retry returned an MCP error.");
        }

        const retryOrderId = getOrderId(retryResponse);

        if (!retryOrderId) {
            throw new Error("Retry did not return an order ID.");
        }

        if (retryOrderId !== originalOrderId) {
            throw new Error(
                "Retry returned a different order ID. Idempotency failed."
            );
        }

        console.log("PASS: Retry returned the original order.");

        console.log("\n5. Final database verification...");

        const finalOrders = await Order.find({
            confirmation: confirmation._id,
            user: userId
        }).lean();

        const finalConfirmation = await OrderConfirmation.findById(
            confirmation._id
        ).lean();

        if (finalOrders.length !== 1) {
            throw new Error(
                `Final order count should be 1; found ${finalOrders.length}.`
            );
        }

        if (finalConfirmation?.status !== "consumed") {
            throw new Error(
                `Expected consumed confirmation; found ${finalConfirmation?.status}.`
            );
        }

        if (
            finalConfirmation.order?.toString() !== originalOrderId
        ) {
            throw new Error("Confirmation is not linked to the original order.");
        }

        console.log("\n========== FINAL TEST RESULT ==========");
        console.log("PASS: Both concurrent requests were processed.");
        console.log("PASS: Exactly one order exists for the confirmation.");
        console.log("PASS: Retry returned the original order ID.");
        console.log("PASS: Confirmation status is consumed.");
        console.log("PASS: Confirmation references the original order.");
        console.log("Order ID:", originalOrderId);
        console.log("Confirmation ID:", confirmation._id.toString());
        console.log("\nConcurrent idempotency test passed.");

    } finally {
        if (client) {
            await client.close().catch(() => {});
        }

        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    }
}

main().catch(error => {
    console.error("\nTEST FAILED:");
    console.error(error.stack || error.message);
    process.exitCode = 1;
});
