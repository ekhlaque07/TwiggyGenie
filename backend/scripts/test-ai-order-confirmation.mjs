
import "dotenv/config";

import dns from "node:dns";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createRequire } from "node:module";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

process.env.NODE_ENV = "test";

const require = createRequire(import.meta.url);

const request = require("supertest");
const app = require("../src/app");

const User = require("../src/models/User");
const Restaurant = require("../src/models/Restaurant");
const Dish = require("../src/models/Dish");
const Order = require("../src/models/Order");
const Conversation = require("../src/models/Conversation");

const {
    cancelOrder
} = require("../src/services/orderService");

async function main() {
    let conversationId = null;
    let createdOrderId = null;

    try {
        const {
            JWT_SECRET,
            MONGODB_URI,
            MCP_TEST_USER_ID
        } = process.env;

        if (!JWT_SECRET || !MONGODB_URI || !MCP_TEST_USER_ID) {
            throw new Error(
                "JWT_SECRET, MONGODB_URI or MCP_TEST_USER_ID is missing."
            );
        }

        console.log("========================================");
        console.log("AI ORDER CONFIRMATION INTEGRATION TEST");
        console.log("========================================");

        console.log("\n1. Connecting to MongoDB...");

        await mongoose.connect(MONGODB_URI, {
            serverSelectionTimeoutMS: 10000
        });

        console.log("PASS: MongoDB connected.");

        console.log("\n2. Verifying test customer...");

        const user = await User.findById(MCP_TEST_USER_ID)
            .select("_id isActive");

        if (!user || !user.isActive) {
            throw new Error(
                "Test customer does not exist or is inactive."
            );
        }

        const token = jwt.sign(
            { sub: user._id.toString() },
            JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "1h",
                issuer: "twiggy-genie",
                audience: "twiggy-genie-api"
            }
        );

        console.log("PASS: Test customer authenticated.");

        console.log("\n3. Finding restaurant and vegetarian dish...");

        const restaurant = await Restaurant.findOne({
            isOpen: true,
            isActive: true
        }).lean();

        if (!restaurant) {
            throw new Error("No open restaurant found.");
        }

        const dish = await Dish.findOne({
            restaurantExternalId: restaurant.externalId,
            isAvailable: true,
            vegType: "veg"
        }).lean();

        if (!dish) {
            throw new Error(
                "No available vegetarian dish found."
            );
        }

        console.log(
            `Restaurant: ${restaurant.name} (${restaurant.externalId})`
        );

        console.log(
            `Dish: ${dish.name} (${dish.externalId})`
        );

        const deliveryAddress = {
            line1: "Test Address, 12 MG Road",
            city: restaurant.address?.city || "Bengaluru",
            state: restaurant.address?.state || "Karnataka",
            pincode: "560001",
            phone: "9999999999"
        };

        console.log("\n4. Recording existing customer orders...");

        const existingOrders = await Order.find({
            user: user._id
        }).select("_id");

        const existingOrderIds = new Set(
            existingOrders.map((order) => order._id.toString())
        );

        console.log(
            `Existing orders: ${existingOrderIds.size}`
        );

        console.log("\n5. Preparing an order through AI chat...");

        const message = `
I want to order exactly 1 ${dish.name}
from ${restaurant.name}.

Verify the restaurant and dish using the available tools.

Delivery address:
${deliveryAddress.line1},
${deliveryAddress.city},
${deliveryAddress.state},
${deliveryAddress.pincode}.

Phone: ${deliveryAddress.phone}.

Payment method: cash.

Prepare the order preview.
Do not place the order until I explicitly confirm.
        `.trim();

        const chatResponse = await request(app)
            .post("/api/ai/chat")
            .set("Authorization", `Bearer ${token}`)
            .send({ message });

        if (![200, 201].includes(chatResponse.status)) {
            console.error("Chat response:", chatResponse.body);

            throw new Error(
                "AI chat failed to prepare the order."
            );
        }

        conversationId =
            chatResponse.body.conversation?._id;

        if (!conversationId) {
            throw new Error(
                "Conversation ID was not returned."
            );
        }

        const savedConversation = await Conversation.findOne({
            _id: conversationId,
            user: user._id
        });

        if (
            !savedConversation?.pendingAction ||
            savedConversation.pendingAction.status !==
                "awaiting_confirmation"
        ) {
            throw new Error(
                "A valid order preview is not awaiting confirmation."
            );
        }

        console.log("PASS: Order preview prepared.");
        console.log(
            "Preview total:",
            savedConversation.pendingAction.preview.totalAmount
        );

        console.log("\n6. Explicitly confirming the order...");

        const confirmationResponse = await request(app)
            .post(
                `/api/ai/conversations/${conversationId}/confirm-order`
            )
            .set("Authorization", `Bearer ${token}`)
            .send({});

        console.log(
            "Confirmation HTTP status:",
            confirmationResponse.status
        );

        if (confirmationResponse.status !== 200) {
            console.error(
                "Confirmation response:",
                confirmationResponse.body
            );

            throw new Error(
                "Order confirmation endpoint did not return HTTP 200. Check the database before attempting another confirmation."
            );
        }

        console.log("PASS: Confirmation endpoint succeeded.");

        console.log("\n7. Verifying the created order...");

        const ordersAfterConfirmation = await Order.find({
            user: user._id
        }).select("_id");

        const newOrders = ordersAfterConfirmation.filter(
            (order) =>
                !existingOrderIds.has(order._id.toString())
        );

        if (newOrders.length !== 1) {
            throw new Error(
                `Expected exactly one new order, found ${newOrders.length}.`
            );
        }

        createdOrderId = newOrders[0]._id;

        const createdOrder = await Order.findOne({
            _id: createdOrderId,
            user: user._id
        });

        if (!createdOrder) {
            throw new Error(
                "Created order could not be retrieved."
            );
        }

        if (
            createdOrder.restaurantExternalId !==
            restaurant.externalId
        ) {
            throw new Error(
                "Created order has an unexpected restaurant."
            );
        }

        console.log("PASS: Exactly one order created.");
        console.log("Order number:", createdOrder.orderNumber);
        console.log("Order status:", createdOrder.status);
        console.log("Total amount:", createdOrder.totalAmount);

        console.log("\n8. Verifying conversation completion...");

        const completedConversation = await Conversation.findOne({
            _id: conversationId,
            user: user._id
        });

        if (
            completedConversation?.pendingAction?.status !==
            "completed"
        ) {
            throw new Error(
                "Pending action was not marked completed."
            );
        }

        console.log(
            "PASS: Pending action marked completed."
        );

        console.log("\n9. Testing duplicate confirmation protection...");

        const duplicateResponse = await request(app)
            .post(
                `/api/ai/conversations/${conversationId}/confirm-order`
            )
            .set("Authorization", `Bearer ${token}`)
            .send({});

        console.log(
            "Duplicate confirmation HTTP status:",
            duplicateResponse.status
        );

        if (duplicateResponse.status !== 409) {
            throw new Error(
                `Expected HTTP 409 for duplicate confirmation, received ${duplicateResponse.status}.`
            );
        }

        const ordersAfterDuplicate = await Order.countDocuments({
            user: user._id
        });

        if (ordersAfterDuplicate !== existingOrderIds.size + 1) {
            throw new Error(
                "Duplicate confirmation changed the order count."
            );
        }

        console.log(
            "PASS: Duplicate confirmation rejected."
        );

        console.log(
            "PASS: No duplicate order was created."
        );

        console.log("\n========================================");
        console.log("PASS: AI ORDER CONFIRMATION WORKS");
        console.log("========================================");

    } catch (error) {
        console.error("\nAI ORDER CONFIRMATION TEST FAILED:");
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        console.log("\n10. Cleaning up test data...");

        if (createdOrderId) {
            try {
                await cancelOrder(
                    createdOrderId.toString(),
                    process.env.MCP_TEST_USER_ID
                );

                console.log("PASS: Test order cancellation requested.");

            } catch (cleanupError) {
                console.error(
                    "TEST ORDER CLEANUP FAILED:",
                    cleanupError.message
                );

                process.exitCode = 1;
            }
        }

        if (conversationId) {
            try {
                await Conversation.deleteOne({
                    _id: conversationId
                });

                console.log("Temporary conversation deleted.");

            } catch (cleanupError) {
                console.error(
                    "Conversation cleanup failed:",
                    cleanupError.message
                );

                process.exitCode = 1;
            }
        }

        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
            console.log("MongoDB disconnected.");
        }
    }
}

main();
