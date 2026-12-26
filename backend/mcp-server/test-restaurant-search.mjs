
import dotenv from "dotenv";
import path from "node:path";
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
const User = require("../src/models/User");

const MCP_URL = "http://127.0.0.1:5001/mcp";

const TEST_RESTAURANT = {
    externalId: "R001",
    latitude: 13.04221,
    longitude: 77.61355
};

const client = new Client({
    name: "twiggy-restaurant-search-test",
    version: "1.0.0"
});

let mongoConnected = false;
let authenticatedUser = null;
let passed = 0;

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

    if (!textContent) {
        return null;
    }

    try {
        return JSON.parse(textContent);
    } catch {
        return textContent;
    }
}

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }

    passed++;
    console.log(`PASS: ${message}`);
}

async function search(argumentsObject = {}) {
    const response = await client.callTool({
        name: "search_restaurants",
        arguments: argumentsObject
    });

    if (response.isError) {
        throw new Error(
            `Restaurant search failed: ${
                JSON.stringify(response.content)
            }`
        );
    }

    const data = getToolData(response);

    assert(
        Array.isArray(data?.restaurants),
        "Search returned a restaurant array."
    );

    return data;
}

async function expectSearchFailure(argumentsObject, description) {
    const response = await client.callTool({
        name: "search_restaurants",
        arguments: argumentsObject
    });

    assert(
        response.isError === true,
        description
    );
}

async function runTests() {
    try {
        // --------------------------------------------------
        // TEST 1: MongoDB connection and profile inspection
        // --------------------------------------------------

        console.log("\n1. Connecting to MongoDB...");

        assert(
            Boolean(process.env.MONGODB_URI),
            "MONGODB_URI is configured."
        );

        await mongoose.connect(process.env.MONGODB_URI);
        mongoConnected = true;

        const userId = process.env.MCP_TEST_USER_ID;

        assert(
            Boolean(userId),
            "MCP_TEST_USER_ID is configured."
        );

        authenticatedUser = await User.findById(userId)
            .select("city diet allergens addresses budget")
            .lean();

        assert(
            Boolean(authenticatedUser),
            "Dedicated MCP test user exists."
        );

        console.log("Test profile:", {
            city: authenticatedUser.city,
            diet: authenticatedUser.diet,
            allergens: authenticatedUser.allergens,
            budget: authenticatedUser.budget
        });

        // --------------------------------------------------
        // TEST 2: MCP authentication
        // --------------------------------------------------

        console.log("\n2. Connecting to authenticated MCP server...");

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

        assert(
            true,
            "Authenticated MCP connection established."
        );

        // --------------------------------------------------
        // TEST 3: Profile-based city selection
        // --------------------------------------------------

        console.log("\n3. Testing profile-based city selection...");

        const profileSearch = await search({
            limit: 50
        });

        const expectedCity =
            authenticatedUser.city ||
            authenticatedUser.addresses?.find(
                (address) => address.isDefault
            )?.city ||
            authenticatedUser.addresses?.[0]?.city;

        if (expectedCity) {
            assert(
                profileSearch.appliedProfileFilters?.city === expectedCity,
                "Search automatically applies the user's profile city."
            );

            const wrongCity = profileSearch.restaurants.find(
                (restaurant) =>
                    restaurant.city?.toLowerCase() !==
                    expectedCity.toLowerCase()
            );

            assert(
                !wrongCity,
                "Profile-based city search does not return restaurants from another city."
            );
        } else {
            console.log(
                "SKIP: Test profile has no city; automatic city filtering cannot be asserted."
            );
        }

        // --------------------------------------------------
        // TEST 4: Dietary profile enforcement
        // --------------------------------------------------

        console.log("\n4. Testing dietary profile enforcement...");

        const expectedDietTypes = {
            veg: ["veg"],
            jain: ["veg"],
            eggetarian: ["veg", "egg"],
            nonveg: undefined
        };

        const expectedTypes =
            expectedDietTypes[authenticatedUser.diet];

        const appliedTypes =
            profileSearch.appliedProfileFilters?.diet;

        if (expectedTypes) {
            assert(
                JSON.stringify(appliedTypes) ===
                    JSON.stringify(expectedTypes),
                "Search applies the dietary types allowed by the profile."
            );
        } else {
            assert(
                appliedTypes === "all",
                "Non-vegetarian profile does not receive an unintended vegetarian-only restriction."
            );
        }

        // A vegetarian profile must not broaden its allowed diet.
        if (
            authenticatedUser.diet === "veg" ||
            authenticatedUser.diet === "jain"
        ) {
            const incompatibleSearch = await search({
                city: expectedCity,
                vegType: "nonveg",
                limit: 50
            });

            assert(
                incompatibleSearch.restaurants.length === 0,
                "A vegetarian/Jain profile cannot broaden search to non-vegetarian dishes."
            );
        }

        // --------------------------------------------------
        // TEST 5: Allergen profile enforcement
        // --------------------------------------------------

        console.log("\n5. Testing allergen profile enforcement...");

        const profileAllergens = (
            authenticatedUser.allergens || []
        ).map((item) => String(item).trim().toLowerCase());

        const appliedAllergens =
            profileSearch.appliedProfileFilters?.allergenExclusions || [];

        for (const allergen of profileAllergens) {
            assert(
                appliedAllergens.includes(allergen),
                `Profile allergen "${allergen}" is included in search exclusions.`
            );
        }

        // --------------------------------------------------
        // TEST 6: Dish-price filter
        // --------------------------------------------------

        console.log("\n6. Testing dish-price filtering...");

        const priceSearch = await search({
            city: expectedCity || undefined,
            minDishPrice: 0,
            maxDishPrice: 500,
            limit: 50
        });

        assert(
            priceSearch.restaurants.every(
                (restaurant) =>
                    restaurant.matchingDishCount > 0 &&
                    restaurant.minimumMatchingDishPrice <= 500
            ),
            "Every returned restaurant has at least one matching dish within the price range."
        );

        // --------------------------------------------------
        // TEST 7: Distance calculation
        // --------------------------------------------------

        console.log("\n7. Testing distance calculation...");

        const distanceSearch = await search({
            city: "Bengaluru",
            customerLatitude: TEST_RESTAURANT.latitude,
            customerLongitude: TEST_RESTAURANT.longitude,
            maxDistanceKm: 1,
            limit: 50
        });

        const targetRestaurant =
            distanceSearch.restaurants.find(
                (restaurant) =>
                    restaurant.externalId ===
                    TEST_RESTAURANT.externalId
            );

        assert(
            Boolean(targetRestaurant),
            "Known nearby restaurant appears within the 1 km distance filter."
        );

        assert(
            Number.isFinite(targetRestaurant.distanceKm),
            "Restaurant distance is returned as a number."
        );

        assert(
            targetRestaurant.distanceKm <= 1,
            "Calculated distance is within the requested maximum."
        );

        assert(
            targetRestaurant.distanceKm < 0.1,
            "Matching restaurant coordinates produce an approximately zero distance."
        );

        // --------------------------------------------------
        // TEST 8: Calculated ETA
        // --------------------------------------------------

        console.log("\n8. Testing calculated ETA...");

        const eta = targetRestaurant.estimatedDeliveryTime;

        assert(
            eta?.source === "calculated_estimate",
            "ETA is marked as a calculated estimate when coordinates exist."
        );

        assert(
            Number.isFinite(eta.min) &&
            Number.isFinite(eta.max),
            "Calculated ETA contains numeric minimum and maximum values."
        );

        assert(
            eta.min > 0 && eta.max >= eta.min,
            "Calculated ETA range is valid."
        );

        // --------------------------------------------------
        // TEST 9: Maximum ETA filter
        // --------------------------------------------------

        console.log("\n9. Testing maximum ETA filter...");

        const etaFilteredSearch = await search({
            city: "Bengaluru",
            customerLatitude: TEST_RESTAURANT.latitude,
            customerLongitude: TEST_RESTAURANT.longitude,
            maxEta: 60,
            limit: 50
        });

        assert(
            etaFilteredSearch.restaurants.every(
                (restaurant) =>
                    restaurant.estimatedDeliveryTime.max <= 60
            ),
            "Every restaurant returned by the maximum ETA filter is within 60 minutes."
        );

        // --------------------------------------------------
        // TEST 10: Missing-coordinate fallback
        // --------------------------------------------------

        console.log("\n10. Testing missing-coordinate fallback...");

        const fallbackSearch = await search({
            city: "Bengaluru",
            limit: 50
        });

        assert(
            fallbackSearch.restaurants.every(
                (restaurant) =>
                    restaurant.distanceKm === null
            ),
            "Search without coordinates does not fabricate restaurant distances."
        );

        assert(
            fallbackSearch.restaurants.every(
                (restaurant) =>
                    restaurant.estimatedDeliveryTime?.source ===
                    "restaurant_estimate"
            ),
            "Search without coordinates labels ETA as restaurant-provided."
        );

        // --------------------------------------------------
        // TEST 11: Invalid coordinate combinations
        // --------------------------------------------------

        console.log("\n11. Testing coordinate validation...");

        await expectSearchFailure(
            {
                city: "Bengaluru",
                customerLatitude: 13.04
            },
            "Latitude without longitude is rejected."
        );

        await expectSearchFailure(
            {
                city: "Bengaluru",
                maxDistanceKm: 5
            },
            "Distance filtering without coordinates is rejected."
        );

        await expectSearchFailure(
            {
                city: "Bengaluru",
                customerLatitude: 100,
                customerLongitude: 77
            },
            "Out-of-range latitude is rejected."
        );

        // --------------------------------------------------
        // TEST 12: Jain filter behavior
        // --------------------------------------------------

        console.log("\n12. Testing Jain filter behavior...");

        if (authenticatedUser.diet === "jain") {
            assert(
                profileSearch.appliedProfileFilters?.jainFriendly === true,
                "Jain profile automatically requires Jain-friendly dishes."
            );
        } else {
            const jainSearch = await search({
                city: expectedCity || undefined,
                jainFriendly: true,
                limit: 50
            });

            assert(
                jainSearch.restaurants.every(
                    (restaurant) =>
                        restaurant.matchingDishCount > 0
                ),
                "Jain search returns only restaurants with matching Jain-friendly dishes."
            );
        }

        // --------------------------------------------------
        // FINAL RESULT
        // --------------------------------------------------

        console.log("\n========================================");
        console.log("RESTAURANT SEARCH TESTS PASSED");
        console.log("========================================");

        console.log(`Passed assertions: ${passed}`);

        console.log("\nVerified:");
        console.log("- Authenticated profile lookup");
        console.log("- Automatic city filtering");
        console.log("- Dietary profile enforcement");
        console.log("- Allergen exclusions");
        console.log("- Dish-price filtering");
        console.log("- Haversine distance calculation");
        console.log("- Calculated ETA");
        console.log("- Maximum ETA filtering");
        console.log("- Missing-coordinate fallback");
        console.log("- Coordinate validation");
        console.log("- Jain-friendly search");

        console.log(
            "\nThese tests do not create orders or modify carts."
        );

    } catch (error) {
        console.error(
            "\nRestaurant search tests failed:"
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
