import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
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

const User = require("../src/models/User");
const Restaurant = require("../src/models/Restaurant");
const Dish = require("../src/models/Dish");

const MCP_URL = "http://127.0.0.1:5001/mcp";

const requiredVariables = [
    "JWT_SECRET",
    "MONGODB_URI",
    "MCP_TEST_USER_ID",
    "MCP_OTHER_TEST_USER_ID"
];

for (const variable of requiredVariables) {
    if (!process.env[variable]) {
        throw new Error(`${variable} is missing from .env`);
    }
}

const primaryUserId = process.env.MCP_TEST_USER_ID;
const secondaryUserId = process.env.MCP_OTHER_TEST_USER_ID;

if (primaryUserId === secondaryUserId) {
    throw new Error("Security tests require two different users");
}

const generateToken = (userId) =>
    jwt.sign(
        { sub: userId },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "1h",
            issuer: "twiggy-genie",
            audience: "twiggy-genie-api"
        }
    );

const createClient = async (userId) => {
    const client = new Client({
        name: "twiggy-genie-security-test",
        version: "1.0.0"
    });

    const transport = new StreamableHTTPClientTransport(
        new URL(MCP_URL),
        {
            requestInit: {
                headers: {
                    Authorization: `Bearer ${generateToken(userId)}`
                }
            }
        }
    );

    await client.connect(transport);

    return client;
};

const readResult = (response) => {
    if (response.isError) {
        const message = response.content
            ?.map((item) => item.text || "")
            .join("\n");

        throw new Error(message || "MCP operation failed");
    }

    if (response.structuredContent) {
        return response.structuredContent;
    }

    const textContent = response.content?.find(
        (item) => item.type === "text"
    );

    if (!textContent) {
        throw new Error("MCP returned no readable content");
    }

    return JSON.parse(textContent.text);
};

const expectToolFailure = async (client, name, args) => {
    try {
        const response = await client.callTool({
            name,
            arguments: args
        });

        if (response.isError) {
            return;
        }

        throw new Error(
            `Expected ${name} to reject the request`
        );
    } catch (error) {
        if (error.message.includes("Expected ")) {
            throw error;
        }

        // Transport or tool-level rejection is acceptable here.
    }
};

const createOrderArguments = (restaurant, dish) => ({
    restaurantId: restaurant.externalId,
    items: [
        {
            dishId: dish.externalId,
            quantity: 1
        }
    ],
    deliveryAddress: {
        line1: "Security Test Address",
        line2: "",
        city: restaurant.address.city,
        state: "West Bengal",
        pincode: "700091",
        phone: "9876543210"
    },
    paymentMethod: "cash"
});

const runTests = async () => {
    let primaryClient;
    let secondaryClient;

    let selectedRestaurant;
    let selectedDish;

    let originalRestaurantOpen;
    let originalDishAvailable;

    let orderNumber;

    try {
        console.log("\n================================");
        console.log("MCP SECURITY TESTS");
        console.log("================================");

        await mongoose.connect(process.env.MONGODB_URI);

        console.log("\n1. Verifying test accounts...");

        const [primaryUser, secondaryUser] = await Promise.all([
            User.findById(primaryUserId).select("_id isActive"),
            User.findById(secondaryUserId).select("_id isActive")
        ]);

        if (!primaryUser?.isActive || !secondaryUser?.isActive) {
            throw new Error(
                "Both test accounts must exist and be active"
            );
        }

        console.log("PASS: Two separate active accounts verified.");

        primaryClient = await createClient(primaryUserId);
        secondaryClient = await createClient(secondaryUserId);

        console.log("PASS: Both customers authenticated.");

        console.log("\n2. Finding test restaurant and dish...");

        selectedRestaurant = await Restaurant.findOne({
            isActive: true,
            isOpen: true
        });

        if (!selectedRestaurant) {
            throw new Error("No open restaurant found");
        }

        selectedDish = await Dish.findOne({
            restaurant: selectedRestaurant._id,
            isAvailable: true
        });

        if (!selectedDish) {
            throw new Error("No available dish found");
        }

        originalRestaurantOpen = selectedRestaurant.isOpen;
        originalDishAvailable = selectedDish.isAvailable;

        console.log(
            `PASS: ${selectedRestaurant.name} / ${selectedDish.name}`
        );

        const orderArguments = createOrderArguments(
            selectedRestaurant,
            selectedDish
        );

        console.log("\n3. Testing cross-user order isolation...");

        const placedResponse = await primaryClient.callTool({
            name: "place_order",
            arguments: orderArguments
        });

        const placedOrder = readResult(placedResponse);
        orderNumber = placedOrder.orderNumber;

        if (!orderNumber) {
            throw new Error("Order number missing");
        }

        const secondaryOrdersResponse =
            await secondaryClient.callTool({
                name: "get_my_orders",
                arguments: {
                    page: 1,
                    limit: 50
                }
            });

        const secondaryOrders = readResult(
            secondaryOrdersResponse
        );

        const leakedOrder = secondaryOrders.orders?.find(
            (order) => order.orderNumber === orderNumber
        );

        if (leakedOrder) {
            throw new Error(
                "SECURITY FAILURE: Another customer's order was exposed"
            );
        }

        console.log(
            "PASS: Second customer cannot see first customer's order."
        );

        console.log("\n4. Testing closed restaurant rejection...");

        await Restaurant.updateOne(
            { _id: selectedRestaurant._id },
            { $set: { isOpen: false } }
        );

        await expectToolFailure(
            primaryClient,
            "place_order",
            orderArguments
        );

        console.log(
            "PASS: Closed restaurant order rejected."
        );

        await Restaurant.updateOne(
            { _id: selectedRestaurant._id },
            { $set: { isOpen: originalRestaurantOpen } }
        );

        console.log("\n5. Testing unavailable dish rejection...");

        await Dish.updateOne(
            { _id: selectedDish._id },
            { $set: { isAvailable: false } }
        );

        await expectToolFailure(
            primaryClient,
            "place_order",
            orderArguments
        );

        console.log(
            "PASS: Unavailable dish order rejected."
        );

        await Dish.updateOne(
            { _id: selectedDish._id },
            { $set: { isAvailable: originalDishAvailable } }
        );

        console.log("\n6. Testing invalid quantity...");

        await expectToolFailure(
            primaryClient,
            "place_order",
            {
                ...orderArguments,
                items: [
                    {
                        dishId: selectedDish.externalId,
                        quantity: 0
                    }
                ]
            }
        );

        console.log(
            "PASS: Zero quantity rejected."
        );

        console.log("\n7. Testing restaurant description isolation...");

        const restaurantResponse =
            await primaryClient.callTool({
                name: "search_restaurants",
                arguments: {
                    city: selectedRestaurant.address.city,
                    limit: 50
                }
            });

        const restaurantData = readResult(restaurantResponse);

        const returnedRestaurant =
            restaurantData.restaurants?.find(
                (restaurant) =>
                    restaurant.externalId ===
                    selectedRestaurant.externalId
            );

        if (!returnedRestaurant) {
            throw new Error(
                "Selected restaurant missing from search results"
            );
        }

        if ("description" in returnedRestaurant) {
            throw new Error(
                "Untrusted restaurant description was exposed to the model"
            );
        }

        console.log(
            "PASS: Raw restaurant description excluded from MCP result."
        );

        // Cancel the test order.
        console.log("\n8. Cleaning up test order...");

        const cancelResponse = await primaryClient.callTool({
            name: "cancel_order",
            arguments: {
                orderId: orderNumber
            }
        });

        const cancelData = readResult(cancelResponse);

        if (cancelData.status !== "cancelled") {
            throw new Error("Test order cancellation failed");
        }

        console.log("PASS: Test order cancelled.");

        console.log("\n================================");
        console.log("ALL SECURITY TESTS PASSED");
        console.log("================================");

    } catch (error) {
        console.error("\nSECURITY TEST FAILED:");
        console.error(error);
        process.exitCode = 1;

    } finally {
        // Restore original catalogue values even after test failure.
        if (selectedRestaurant && originalRestaurantOpen !== undefined) {
            await Restaurant.updateOne(
                { _id: selectedRestaurant._id },
                { $set: { isOpen: originalRestaurantOpen } }
            ).catch(() => {});
        }

        if (selectedDish && originalDishAvailable !== undefined) {
            await Dish.updateOne(
                { _id: selectedDish._id },
                { $set: { isAvailable: originalDishAvailable } }
            ).catch(() => {});
        }

        if (primaryClient) {
            await primaryClient.close().catch(() => {});
        }

        if (secondaryClient) {
            await secondaryClient.close().catch(() => {});
        }

        await mongoose.disconnect().catch(() => {});
    }
};

runTests();
