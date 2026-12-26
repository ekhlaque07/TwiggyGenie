import dns from "node:dns";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

dotenv.config({
    path: path.resolve(__dirname, "../.env")
});
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const mongoose = require("mongoose");
const User = require("../src/models/User");
const Dish = require("../src/models/Dish");
const Restaurant = require("../src/models/Restaurant");

const {
    normalizeAllergen,
    extractCanonicalAllergens,
    getMatchingDishInformation
} = require("../src/services/restaurantService");

let passed = 0;

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }

    passed++;
    console.log(`PASS: ${message}`);
}

async function runTests() {
    try {
        console.log("\n=== ALLERGEN FILTERING TEST ===\n");

        assert(
            Boolean(process.env.MONGODB_URI),
            "MongoDB connection string is configured."
        );

        assert(
            Boolean(process.env.MCP_TEST_USER_ID),
            "MCP test user ID is configured."
        );

        await mongoose.connect(process.env.MONGODB_URI);

        const user = await User.findById(
            process.env.MCP_TEST_USER_ID
        )
            .select("allergens diet")
            .lean();

        assert(Boolean(user), "Test user exists.");

        const allergens = user.allergens || [];

        assert(
            allergens.length > 0,
            "Test user has at least one configured allergen."
        );

        console.log("Profile allergens:", allergens);

        // 1. Canonical alias verification

        const aliasTests = [
            ["peanut", "peanut"],
            ["peanuts", "peanut"],
            ["groundnut", "peanut"],
            ["groundnuts", "peanut"],
            ["milk", "dairy"],
            ["casein", "dairy"],
            ["whey", "dairy"],
            ["soya", "soy"],
            ["soybean", "soy"],
            ["eggs", "egg"],
            ["wheat", "gluten"]
        ];

        for (const [input, expected] of aliasTests) {
            assert(
                normalizeAllergen(input) === expected,
                `"${input}" normalizes to "${expected}".`
            );
        }

        // 2. Dataset inspection

        const restaurants = await Restaurant.find({
            isActive: true
        })
            .select("_id")
            .lean();

        const restaurantIds = restaurants.map(
            restaurant => restaurant._id
        );

        const dishes = await Dish.find({
            restaurant: { $in: restaurantIds },
            isAvailable: true
        })
            .select("_id restaurant allergens")
            .lean();

        assert(
            dishes.length > 0,
            "Available dishes exist in the dataset."
        );

        const excluded = new Set(
            extractCanonicalAllergens(allergens)
        );

        const unsafeDishes = dishes.filter(dish => {
            const dishAllergens = extractCanonicalAllergens(
                dish.allergens
            );

            return dishAllergens.some(
                allergen => excluded.has(allergen)
            );
        });

        console.log("\nDataset inspection:");
        console.log("Available dishes:", dishes.length);
        console.log("Unsafe matching dishes:", unsafeDishes.length);
        console.log("Excluded allergens:", [...excluded]);

        // 3. Compare actual production filtering against dataset

        const expectedSafeCounts = new Map();

        for (const dish of dishes) {
            const dishAllergens = extractCanonicalAllergens(
                dish.allergens
            );

            const unsafe = dishAllergens.some(
                allergen => excluded.has(allergen)
            );

            if (unsafe) {
                continue;
            }

            const id = dish.restaurant.toString();

            expectedSafeCounts.set(
                id,
                (expectedSafeCounts.get(id) || 0) + 1
            );
        }

        const actual = await getMatchingDishInformation(
            restaurantIds,
            { allergens }
        );

        for (const restaurantId of restaurantIds) {
            const id = restaurantId.toString();

            const expectedCount =
                expectedSafeCounts.get(id) || 0;

            const actualCount =
                actual.information.get(id)?.matchingDishCount || 0;

            assert(
                actualCount === expectedCount,
                `Restaurant ${id}: production matching count excludes unsafe dishes.`
            );
        }

        assert(
            actual.hasDishFilters === true,
            "Allergen filtering is active."
        );

        if (unsafeDishes.length > 0) {
            console.log(
                "\nPASS: Actual dataset contains allergen-bearing dishes, and production filtering excludes them."
            );
        } else {
            console.log(
                "\nWARNING: No available dataset dishes matched this user's allergens. Alias rules passed, but real unsafe-dish exclusion was not exercised by the dataset."
            );
        }

        console.log("\n==================================");
        console.log("ALLERGEN FILTERING TEST COMPLETED");
        console.log("Passed assertions:", passed);
        console.log("==================================");

    } catch (error) {
        console.error("\nTEST FAILED:");
        console.error(error);
        process.exitCode = 1;

    } finally {
        await mongoose.disconnect().catch(() => {});
    }
}

runTests();
