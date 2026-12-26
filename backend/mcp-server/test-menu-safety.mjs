
import dotenv from "dotenv";
import dns from "node:dns";
import mongoose from "mongoose";
import { createRequire } from "node:module";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const require = createRequire(import.meta.url);

const Dish = require("../src/models/Dish");
const Restaurant = require("../src/models/Restaurant");
const dishService = require("../src/services/dishService");

const assert = (condition, message) => {
    if (!condition) throw new Error(`FAIL: ${message}`);
    console.log(`PASS: ${message}`);
};

async function main() {
    try {
        assert(
            Boolean(process.env.MONGODB_URI || process.env.MONGO_URI),
            "MongoDB connection string is configured."
        );

        await mongoose.connect(
            process.env.MONGODB_URI || process.env.MONGO_URI
        );

        console.log("PASS: MongoDB connected.");

        const availableDishes = await Dish.find({
            isAvailable: true
        }).lean();

        const unsafeDish = availableDishes.find((dish) =>
            dishService
                .extractAllergens(dish.allergens || [])
                .includes("peanut")
        );

        assert(unsafeDish, "An available peanut-containing dish exists.");

        const restaurant = await Restaurant.findById(
            unsafeDish.restaurant
        ).lean();

        assert(restaurant, "Unsafe dish has a restaurant.");

        console.log("Unsafe test dish:", unsafeDish.name);
        console.log("Restaurant:", restaurant.name);

        const filters = {
            search: unsafeDish.name,
            allergens: ["peanuts"],
            vegType: ["veg"],
            page: 1,
            limit: 50
        };

        console.log("\n1. Testing getMenu...");

        const menu = await dishService.getMenu(
            restaurant._id.toString(),
            filters
        );

        assert(menu, "Menu returned successfully.");

        const unsafeMenuResults = menu.dishes.filter(
            (dish) =>
                dishService
                    .extractAllergens(dish.allergens || [])
                    .includes("peanut")
        );

        assert(
            unsafeMenuResults.length === 0,
            "getMenu excludes peanut-containing dishes."
        );

        console.log("\n2. Testing searchDishes...");

        const searchResults = await dishService.searchDishes(filters);

        const unsafeSearchResults = searchResults.dishes.filter(
            (dish) =>
                dishService
                    .extractAllergens(dish.allergens || [])
                    .includes("peanut")
        );

        assert(
            unsafeSearchResults.length === 0,
            "searchDishes excludes peanut-containing dishes."
        );

        console.log("\n==================================");
        console.log("MENU SAFETY TEST PASSED");
        console.log("==================================");
    } catch (error) {
        console.error("\nMENU SAFETY TEST FAILED:");
        console.error(error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

main();
