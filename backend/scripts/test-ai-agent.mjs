
import "dotenv/config";

import dns from "node:dns";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createRequire } from "node:module";

import {
    runAiTurn
} from "../src/services/aiAgentService.mjs";

// Use the DNS servers already used by the backend configuration.
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const require = createRequire(import.meta.url);

const Conversation = require("../src/models/Conversation");
const User = require("../src/models/User");

async function main() {
    let conversation = null;

    try {
        const {
            JWT_SECRET,
            MONGODB_URI,
            MCP_TEST_USER_ID
        } = process.env;

        if (!JWT_SECRET || !MCP_TEST_USER_ID || !MONGODB_URI) {
            throw new Error(
                "JWT_SECRET, MONGODB_URI or MCP_TEST_USER_ID is missing from .env"
            );
        }

        console.log("Connecting to MongoDB...");

        await mongoose.connect(MONGODB_URI, {
            serverSelectionTimeoutMS: 10000
        });

        console.log("MongoDB connected.");

        const user = await User.findById(MCP_TEST_USER_ID)
            .select("_id isActive");

        if (!user || !user.isActive) {
            throw new Error(
                "MCP_TEST_USER_ID does not belong to an active customer."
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

        conversation = await Conversation.create({
            user: user._id,
            title: "AI Agent Automated Test",
            messages: []
        });

        console.log("\n================================");
        console.log("TWIGGY GENIE AI AGENT TEST");
        console.log("================================");

        const message =
            "Find vegetarian restaurants in Bengaluru with a rating of at least 4. Show me the best options. Use actual vegetarian dishes to identify restaurants offering vegetarian food.";

        console.log("\nCustomer:");
        console.log(message);

        console.log("\nGemini is processing the request...");

        const result = await runAiTurn({
            message,
            accessToken: token,
            userId: user._id.toString(),
            conversationId: conversation._id.toString()
        });

        console.log("\n================================");
        console.log("AI AGENT RESPONSE");
        console.log("================================");

        console.log("\nGemini:");
        console.log(result.reply);

        console.log("\nExecuted tools:");

        for (const tool of result.toolCalls) {
            console.log({
                name: tool.name,
                arguments: tool.arguments,
                success: tool.success
            });
        }

        if (!result.toolCalls.length) {
            throw new Error(
                "Gemini did not execute any MCP tools for this request."
            );
        }

        const allowedTools = [
            "search_restaurants",
            "get_restaurant_menu",
            "search_dishes"
        ];

        const unexpectedTools = result.toolCalls.filter(
            tool => !allowedTools.includes(tool.name)
        );

        if (unexpectedTools.length) {
            throw new Error(
                "Unexpected tool execution detected during restaurant discovery."
            );
        }

        console.log("\nModel used:", result.modelUsed);
        console.log("Interaction ID:", result.interactionId);

        console.log("\n================================");
        console.log("PASS: GEMINI MCP AGENT WORKS");
        console.log("================================");

    } catch (error) {
        console.error("\nAI AGENT TEST FAILED:");
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (conversation) {
            try {
                await Conversation.deleteOne({
                    _id: conversation._id
                });

                console.log("\nTemporary test conversation deleted.");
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
