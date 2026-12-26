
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

async function main() {
    let conversation = null;

    try {
        const {
            JWT_SECRET,
            MONGODB_URI,
            MCP_TEST_USER_ID
        } = process.env;

        if (!JWT_SECRET || !MONGODB_URI || !MCP_TEST_USER_ID) {
            throw new Error(
                "JWT_SECRET, MONGODB_URI or MCP_TEST_USER_ID is missing from .env"
            );
        }

        console.log("========================================");
        console.log("AI ORDER PREPARATION INTEGRATION TEST");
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

        console.log("\n3. Finding an open restaurant...");

        const restaurant = await Restaurant.findOne({
            isOpen: true,
            isActive: true
        }).lean();

        if (!restaurant) {
            throw new Error(
                "No open and active restaurant was found."
            );
        }

        console.log(
            `PASS: ${restaurant.name} (${restaurant.externalId})`
        );

        console.log("\n4. Finding an available vegetarian dish...");

        const dish = await Dish.findOne({
            restaurantExternalId: restaurant.externalId,
            isAvailable: true,
            vegType: "veg"
        }).lean();

        if (!dish) {
            throw new Error(
                "No available vegetarian dish was found for the selected restaurant."
            );
        }

        console.log(
            `PASS: ${dish.name} (${dish.externalId})`
        );

        const city = restaurant.address?.city || "Bengaluru";

        const deliveryAddress = {
            line1: "Test Address, 12 MG Road",
            city,
            state: restaurant.address?.state || "Karnataka",
            pincode: "560001",
            phone: "9999999999"
        };

        console.log("\n5. Recording existing order count...");

        const orderCountBefore = await Order.countDocuments({
            user: user._id
        });

        console.log(
            `Existing customer orders: ${orderCountBefore}`
        );

        console.log("\n6. Sending order request through AI chat...");

        const message = `
I want to order exactly 1 ${dish.name}
from ${restaurant.name}.

Please use the restaurant and dish data to verify
the item and its availability.

Delivery address:
${deliveryAddress.line1},
${deliveryAddress.city},
${deliveryAddress.state},
${deliveryAddress.pincode}.

Phone: ${deliveryAddress.phone}.

Payment method: cash.

Prepare the order preview for me.
Do not place the order.
Show me the complete price breakdown and ask for confirmation.
        `.trim();

        console.log("\nCustomer message:");
        console.log(message);

        const response = await request(app)
            .post("/api/ai/chat")
            .set("Authorization", `Bearer ${token}`)
            .send({ message });

        console.log("\nAI chat HTTP status:", response.status);

        if (![200, 201].includes(response.status)) {
            console.error("API response:", response.body);

            throw new Error(
                response.body?.message ||
                "AI chat API request failed."
            );
        }

        console.log("\nGemini response:");
        console.log(response.body.message);

        conversation = response.body.conversation;

        if (!conversation?._id) {
            throw new Error(
                "AI chat did not return a conversation ID."
            );
        }

        console.log("\n7. Verifying pending order preview...");

        const savedConversation = await Conversation.findOne({
            _id: conversation._id,
            user: user._id
        });

        if (!savedConversation) {
            throw new Error(
                "Conversation was not saved in MongoDB."
            );
        }

        const pendingAction = savedConversation.pendingAction;

        if (!pendingAction) {
            throw new Error(
                "No pending order action was saved. Gemini may not have called prepare_order."
            );
        }

        if (pendingAction.type !== "place_order") {
            throw new Error(
                `Unexpected pending action type: ${pendingAction.type}`
            );
        }

        if (pendingAction.status !== "awaiting_confirmation") {
            throw new Error(
                `Unexpected pending action status: ${pendingAction.status}`
            );
        }

        console.log("PASS: Pending order preview saved.");
        console.log("Status:", pendingAction.status);

        console.log("\nOrder preview:");
        console.log(
            JSON.stringify(pendingAction.preview, null, 2)
        );

        console.log("\n8. Verifying that no order was placed...");

        const orderCountAfter = await Order.countDocuments({
            user: user._id
        });

        if (orderCountAfter !== orderCountBefore) {
            throw new Error(
                "Order count changed during preparation. An order may have been created without confirmation."
            );
        }

        console.log(
            "PASS: No order was created during preparation."
        );

        console.log("\n========================================");
        console.log("PASS: AI ORDER PREPARATION WORKS");
        console.log("========================================");

    } catch (error) {
        console.error("\nAI ORDER PREPARATION TEST FAILED:");
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (conversation?._id) {
            try {
                await Conversation.deleteOne({
                    _id: conversation._id
                });

                console.log("\nTemporary conversation deleted.");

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
