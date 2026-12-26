
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";

import {
    Client,
    StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({
    path: path.resolve(__dirname, "../.env")
});

const MCP_URL = "http://127.0.0.1:5001/mcp";

const requiredVariables = [
    "JWT_SECRET",
    "MCP_TEST_USER_ID"
];

for (const variable of requiredVariables) {
    if (!process.env[variable]) {
        throw new Error(`${variable} is missing from .env`);
    }
}

// Generate a fresh test token using the same claims as the API.
const token = jwt.sign(
    {
        sub: process.env.MCP_TEST_USER_ID
    },
    process.env.JWT_SECRET,
    {
        algorithm: "HS256",
        expiresIn: "1h",
        issuer: "twiggy-genie",
        audience: "twiggy-genie-api"
    }
);

const client = new Client({
    name: "twiggy-genie-order-workflow-test",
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

const assert = (condition, message) => {
    if (!condition) {
        throw new Error(message);
    }
};

// Read structured MCP results, with text fallback.
const readResult = (response) => {
    if (response.isError) {
        const message = response.content
            ?.map((item) => item.text || "")
            .join("\n");

        throw new Error(message || "MCP tool execution failed");
    }

    if (response.structuredContent) {
        return response.structuredContent;
    }

    const textContent = response.content?.find(
        (item) => item.type === "text"
    );

    if (!textContent) {
        throw new Error("MCP tool returned no readable content");
    }

    return JSON.parse(textContent.text);
};

const runTests = async () => {
    let orderNumber;

    try {
        console.log("\n==================================");
        console.log("TWIGGY GENIE ORDER WORKFLOW TEST");
        console.log("==================================");

        // TEST 1: Connect.
        console.log("\n1. Connecting to MCP server...");

        await client.connect(transport);

        console.log("PASS: Authenticated MCP connection.");

        // TEST 2: Discover an open restaurant.
        console.log("\n2. Finding an open restaurant...");

        const restaurantResponse = await client.callTool({
            name: "search_restaurants",
            arguments: {
                isOpen: true,
                limit: 50
            }
        });

        const restaurantData = readResult(restaurantResponse);

        const restaurant = restaurantData.restaurants?.find(
            (item) => item.externalId
        );

        assert(
            restaurant,
            "No open restaurant was found"
        );

        console.log(
            `PASS: Selected ${restaurant.name} (${restaurant.externalId}).`
        );

        // TEST 3: Get its available menu.
        console.log("\n3. Retrieving restaurant menu...");

        const menuResponse = await client.callTool({
            name: "get_restaurant_menu",
            arguments: {
                restaurantId: restaurant.externalId,
                limit: 50
            }
        });

        const menuData = readResult(menuResponse);

        const dish = menuData.dishes?.find(
            (item) =>
                item.externalId &&
                item.isAvailable !== false &&
                Number.isFinite(item.price)
        );

        assert(
            dish,
            "No available dish found in the selected restaurant"
        );

        console.log(
            `PASS: Selected ${dish.name} (${dish.externalId}), ₹${dish.price}.`
        );

        // TEST 4: Place order.
        console.log("\n4. Placing an order...");

        const orderResponse = await client.callTool({
            name: "place_order",
            arguments: {
                restaurantId: restaurant.externalId,
                items: [
                    {
                        dishId: dish.externalId,
                        quantity: 1
                    }
                ],
                deliveryAddress: {
                    line1: "Salt Lake",
                    line2: "Sector V",
                    city: restaurant.city || "Kolkata",
                    state: "West Bengal",
                    pincode: "700091",
                    phone: "9876543210"
                },
                paymentMethod: "cash"
            }
        });

        const orderData = readResult(orderResponse);

        orderNumber = orderData.orderNumber;

        assert(
            orderNumber,
            "Order was created without an order number"
        );

        assert(
            orderData.status === "pending",
            `Expected pending status, received ${orderData.status}`
        );

        console.log(`PASS: Order placed: ${orderNumber}`);
        console.log(`Total amount: ₹${orderData.totalAmount}`);

        // TEST 5: Retrieve customer orders.
        console.log("\n5. Retrieving customer orders...");

        const ordersResponse = await client.callTool({
            name: "get_my_orders",
            arguments: {
                page: 1,
                limit: 50
            }
        });

        const ordersData = readResult(ordersResponse);

        const savedOrder = ordersData.orders?.find(
            (item) => item.orderNumber === orderNumber
        );

        assert(
            savedOrder,
            "Newly created order was not found in customer orders"
        );

        console.log("PASS: Newly created order retrieved.");

        // TEST 6: Cancel order.
        console.log("\n6. Cancelling the order...");

        const cancelResponse = await client.callTool({
            name: "cancel_order",
            arguments: {
                orderId: orderNumber
            }
        });

        const cancelData = readResult(cancelResponse);

        assert(
            cancelData.status === "cancelled",
            `Expected cancelled status, received ${cancelData.status}`
        );

        console.log("PASS: Order cancelled successfully.");

        // TEST 7: Verify cancellation.
        console.log("\n7. Verifying cancelled order...");

        const finalOrdersResponse = await client.callTool({
            name: "get_my_orders",
            arguments: {
                status: "cancelled",
                page: 1,
                limit: 50
            }
        });

        const finalOrdersData = readResult(finalOrdersResponse);

        const cancelledOrder = finalOrdersData.orders?.find(
            (item) => item.orderNumber === orderNumber
        );

        assert(
            cancelledOrder,
            "Cancelled order was not found in cancelled orders"
        );

        assert(
            cancelledOrder.status === "cancelled",
            "Order status was not persisted as cancelled"
        );

        console.log("PASS: Cancellation persisted in MongoDB.");

        console.log("\n==================================");
        console.log("ALL ORDER WORKFLOW TESTS PASSED");
        console.log("==================================");

    } catch (error) {
        console.error("\nORDER WORKFLOW TEST FAILED:");
        console.error(error);
        process.exitCode = 1;

    } finally {
        await client.close().catch(() => {});
    }
};

runTests();
