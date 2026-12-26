
import dotenv from "dotenv";
import path from "node:path";
import crypto from "node:crypto";
import dns from "node:dns";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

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
const OrderConfirmation = require("../src/models/OrderConfirmation");

const MCP_URL = "http://127.0.0.1:5001/mcp";
const TEST_RESTAURANT_ID = "R001";

const TEST_DELIVERY_ADDRESS = {
    line1: "Test Address, MG Road",
    line2: "Near Test Landmark",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
    phone: "9876543210"
};

const client = new Client({
    name: "twiggy-genie-confirmation-security-test",
    version: "1.5.0"
});

let mongoConnected = false;

function generateTestToken() {
    const output = execFileSync(
        process.execPath,
        [path.resolve(__dirname, "generate-test-token.mjs")],
        { encoding: "utf8" }
    );

    const token = output.trim().split("\n").at(-1);

    if (!token) {
        throw new Error("Could not generate MCP test token.");
    }

    return token;
}

function getToolData(response) {
    if (response.structuredContent) {
        return response.structuredContent;
    }

    const textContent = response.content?.find(
        (item) => item.type === "text"
    )?.text;

    if (textContent) {
        try {
            return JSON.parse(textContent);
        } catch {
            return textContent;
        }
    }

    return null;
}

function assertSuccess(response, toolName) {
    if (response.isError) {
        throw new Error(
            `${toolName} failed: ${JSON.stringify(response.content)}`
        );
    }
}

function assertFailure(response, toolName) {
    if (!response.isError) {
        throw new Error(
            `SECURITY FAILURE: ${toolName} unexpectedly succeeded.`
        );
    }
}

async function callTool(name, args = {}) {
    return client.callTool({
        name,
        arguments: args
    });
}

async function runTests() {
    let confirmationId = null;

    try {
        // --------------------------------------------------
        // TEST 1: Unauthenticated access
        // --------------------------------------------------

        console.log("\n1. Testing unauthenticated access...");

        const unauthorizedResponse = await fetch(MCP_URL, {
            method: "GET"
        });

        if (unauthorizedResponse.status !== 401) {
            throw new Error(
                `Expected HTTP 401, received ${unauthorizedResponse.status}`
            );
        }

        console.log("PASS: Unauthenticated access rejected.");

        // --------------------------------------------------
        // TEST 2: Authenticated MCP connection
        // --------------------------------------------------

        console.log("\n2. Connecting to MCP server...");

        const token = generateTestToken();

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

        console.log("PASS: MCP connection established.");

        // --------------------------------------------------
        // TEST 3: Tool discovery
        // --------------------------------------------------

        console.log("\n3. Checking mandatory MCP tools...");

        const toolsResponse = await client.listTools();

        const availableTools = toolsResponse.tools.map(
            (tool) => tool.name
        );

        console.log("Available tools:", availableTools);

        const requiredTools = [
            "search_restaurants",
            "get_menu",
            "add_to_cart",
            "view_cart",
            "preview_order",
            "approve_budget_overrun",
            "approve_high_value_order",
            "place_order",
            "track_order"
        ];

        for (const toolName of requiredTools) {
            if (!availableTools.includes(toolName)) {
                throw new Error(
                    `Missing mandatory MCP tool: ${toolName}`
                );
            }
        }

        console.log("PASS: All mandatory MCP tools discovered.");

        // --------------------------------------------------
        // TEST 4: Confirmation ID schema
        // --------------------------------------------------

        console.log("\n4. Checking place_order schema...");

        const placeOrderTool = toolsResponse.tools.find(
            (tool) => tool.name === "place_order"
        );

        const schema = placeOrderTool?.inputSchema;

        if (!schema?.properties?.confirmationId) {
            throw new Error(
                "place_order does not define confirmationId."
            );
        }

        if (!(schema.required || []).includes("confirmationId")) {
            throw new Error(
                "confirmationId is not required."
            );
        }

        console.log("PASS: confirmationId is required.");

        // --------------------------------------------------
        // TEST 5: Restaurant search
        // --------------------------------------------------

        console.log("\n5. Testing restaurant search...");

        const restaurantResponse = await callTool(
            "search_restaurants",
            {
                city: "Bengaluru",
                limit: 5
            }
        );

        assertSuccess(
            restaurantResponse,
            "search_restaurants"
        );

        console.log("PASS: Restaurant search executed.");

        // --------------------------------------------------
        // TEST 6: Menu retrieval
        // --------------------------------------------------

        console.log("\n6. Testing menu retrieval...");

        const menuResponse = await callTool(
            "get_menu",
            {
                restaurantId: TEST_RESTAURANT_ID,
                limit: 5
            }
        );

        assertSuccess(menuResponse, "get_menu");

        console.log("PASS: Menu retrieval executed.");

        // --------------------------------------------------
        // TEST 7: Invalid confirmation rejection
        // --------------------------------------------------

        console.log("\n7. Testing invalid confirmation rejection...");

        const invalidResponse = await callTool(
            "place_order",
            {
                confirmationId: "invalid-confirmation-id-123456789"
            }
        );

        assertFailure(
            invalidResponse,
            "place_order with invalid confirmation"
        );

        console.log("PASS: Invalid confirmation rejected.");

        // --------------------------------------------------
        // TEST 8: View dedicated test cart
        // --------------------------------------------------

        console.log("\n8. Checking dedicated test cart...");

        const cartResponse = await callTool("view_cart");

        assertSuccess(cartResponse, "view_cart");

        const cartData = getToolData(cartResponse);
        const cart = cartData?.cart ?? cartData;

        console.log(
            "Cart:",
            JSON.stringify(cart, null, 2)
        );

        if (
            !cart ||
            !Array.isArray(cart.items) ||
            cart.items.length === 0
        ) {
            throw new Error(
                "Dedicated test cart is empty. Add a test dish before running this test."
            );
        }

        // --------------------------------------------------
        // TEST 9: Create a fresh order preview
        // --------------------------------------------------

        console.log("\n9. Creating a fresh order preview...");

        const previewResponse = await callTool(
            "preview_order",
            {
                deliveryAddress: TEST_DELIVERY_ADDRESS,
                paymentMethod: "cash"
            }
        );

        assertSuccess(previewResponse, "preview_order");

        const previewData = getToolData(previewResponse);
        confirmationId = previewData?.confirmationId;

        const preview = previewData?.preview;
        const budget = previewData?.budget;

        console.log(
            "Preview:",
            JSON.stringify(previewData, null, 2)
        );

        if (!confirmationId) {
            throw new Error(
                "Preview did not return a confirmation ID."
            );
        }

        if (!preview) {
            throw new Error(
                "Preview details are missing."
            );
        }

        if (!budget || typeof budget.requiresApproval !== "boolean") {
            throw new Error(
                "Preview did not return valid budget information."
            );
        }

        if (
            previewData.requiresBudgetApproval !==
            budget.requiresApproval
        ) {
            throw new Error(
                "Budget approval flags are inconsistent."
            );
        }

        if (typeof previewData.requiresHighValueApproval !== "boolean") {
            throw new Error(
                "Preview did not return requiresHighValueApproval."
            );
        }

        console.log("PASS: Fresh preview generated.");
        console.log(
            `Profile budget: ₹${budget.profileBudget}`
        );
        console.log(
            `Order total: ₹${budget.orderTotal}`
        );
        console.log(
            `Budget approval required: ${budget.requiresApproval}`
        );
        console.log(
            `High-value approval required: ${previewData.requiresHighValueApproval}`
        );

        // --------------------------------------------------
        // TEST 10: Budget approval enforcement
        // --------------------------------------------------

        console.log("\n10. Testing budget approval enforcement...");

        if (budget.requiresApproval === true) {
            // Attempt placement before budget approval.
            // This must fail and must not create an order.

            const beforeBudgetApproval = await callTool(
                "place_order",
                {
                    confirmationId
                }
            );

            assertFailure(
                beforeBudgetApproval,
                "place_order before budget approval"
            );

            console.log(
                "PASS: Order rejected before budget approval."
            );

            // Record budget-overrun approval.

            const budgetApprovalResponse = await callTool(
                "approve_budget_overrun",
                {
                    confirmationId
                }
            );

            assertSuccess(
                budgetApprovalResponse,
                "approve_budget_overrun"
            );

            console.log(
                "PASS: Budget-overrun approval recorded."
            );

            console.log(
                "Budget approval response:",
                JSON.stringify(
                    getToolData(budgetApprovalResponse),
                    null,
                    2
                )
            );
        } else {
            console.log(
                "Budget is not exceeded. Budget approval is correctly not required."
            );
        }

        // --------------------------------------------------
        // TEST 11: High-value approval enforcement
        // --------------------------------------------------

        console.log("\n11. Testing high-value approval enforcement...");

        if (previewData.requiresHighValueApproval === true) {
            // If budget approval was required, it has now been recorded.
            // Therefore this rejection specifically checks the separate
            // high-value approval requirement.

            const beforeHighValueApproval = await callTool(
                "place_order",
                {
                    confirmationId
                }
            );

            assertFailure(
                beforeHighValueApproval,
                "place_order before high-value approval"
            );

            console.log(
                "PASS: Order rejected without separate high-value approval."
            );

            const highValueApprovalResponse = await callTool(
                "approve_high_value_order",
                {
                    confirmationId
                }
            );

            assertSuccess(
                highValueApprovalResponse,
                "approve_high_value_order"
            );

            console.log(
                "PASS: Separate high-value approval recorded."
            );
        } else {
            console.log(
                "Order is not above the high-value threshold. High-value approval is not required."
            );
        }

        // IMPORTANT:
        // This test intentionally does not call place_order after
        // all approvals. No actual order should be created.

        console.log(
            "\nPASS: Both approval requirements were tested independently where applicable."
        );

        // --------------------------------------------------
        // TEST 12: Connect to MongoDB
        // --------------------------------------------------

        console.log("\n12. Connecting to MongoDB for expiry simulation...");

        if (!process.env.MONGODB_URI) {
            throw new Error(
                "MONGODB_URI is missing from .env."
            );
        }

        await mongoose.connect(process.env.MONGODB_URI);
        mongoConnected = true;

        console.log("PASS: MongoDB connected.");

        // --------------------------------------------------
        // TEST 13: Expire only this confirmation
        // --------------------------------------------------

        console.log("\n13. Expiring the generated confirmation...");

        const tokenHash = crypto
            .createHash("sha256")
            .update(confirmationId)
            .digest("hex");

        const expiredConfirmation =
            await OrderConfirmation.findOneAndUpdate(
                {
                    tokenHash,
                    status: "pending"
                },
                {
                    $set: {
                        expiresAt: new Date(Date.now() - 60_000)
                    }
                },
                {
                    returnDocument: "after"
                }
            );

        if (!expiredConfirmation) {
            throw new Error(
                "Could not locate the pending confirmation in MongoDB."
            );
        }

        console.log(
            "PASS: Confirmation expiry timestamp moved into the past."
        );

        console.log(
            "Expired at:",
            expiredConfirmation.expiresAt.toISOString()
        );

        // --------------------------------------------------
        // TEST 14: Verify expired confirmation rejection
        // --------------------------------------------------

        console.log(
            "\n14. Testing expired confirmation rejection..."
        );

        const expiredOrderResponse = await callTool(
            "place_order",
            {
                confirmationId
            }
        );

        assertFailure(
            expiredOrderResponse,
            "place_order with expired confirmation"
        );

        console.log(
            "PASS: Expired confirmation rejected."
        );

        console.log(
            "Rejection response:",
            JSON.stringify(
                expiredOrderResponse.content,
                null,
                2
            )
        );

        // --------------------------------------------------
        // FINAL RESULT
        // --------------------------------------------------

        console.log("\n========================================");
        console.log("CONFIRMATION SECURITY TESTS PASSED");
        console.log("========================================");

        console.log("\nVerified:");
        console.log("- Unauthenticated access rejection");
        console.log("- Authenticated MCP connection");
        console.log("- Mandatory MCP tool registration");
        console.log("- Budget approval tool registration");
        console.log("- Confirmation ID required by place_order");
        console.log("- Restaurant search");
        console.log("- Menu retrieval");
        console.log("- Invalid confirmation rejection");
        console.log("- Fresh order preview generation");
        console.log("- Budget requirement detection");
        console.log("- Budget approval enforcement");
        console.log("- Separate high-value approval enforcement");
        console.log("- Expired confirmation rejection");

        console.log(
            "\nNo actual order was placed during these tests."
        );

    } catch (error) {
        console.error(
            "\nConfirmation security test failed:"
        );

        console.error(error);
        process.exitCode = 1;

    } finally {
        await client.close().catch(() => {});

        if (mongoConnected) {
            await mongoose.disconnect().catch(() => {});
        }
    }
}

runTests();
