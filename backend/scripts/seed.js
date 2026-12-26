
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");

require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const connectDB = require("../src/config/database");

const Restaurant = require("../src/models/Restaurant");
const Dish = require("../src/models/Dish");

const DATA_DIR = path.join(__dirname, "../data");

const readJSON = (filename) => {
    const filePath = path.join(DATA_DIR, filename);

    if (!fs.existsSync(filePath)) {
        throw new Error(`Dataset file not found: ${filePath}`);
    }

    return JSON.parse(
        fs.readFileSync(filePath, "utf-8")
    );
};

const validateDataset = (restaurants, dishes) => {
    if (restaurants.length !== 120) {
        throw new Error(
            `Expected 120 restaurants, received ${restaurants.length}`
        );
    }

    if (dishes.length !== 3000) {
        throw new Error(
            `Expected 3000 dishes, received ${dishes.length}`
        );
    }

    const restaurantIds = new Set(
        restaurants.map(r => r.id)
    );

    const dishIds = new Set(
        dishes.map(d => d.id)
    );

    if (restaurantIds.size !== restaurants.length) {
        throw new Error("Duplicate restaurant IDs found");
    }

    if (dishIds.size !== dishes.length) {
        throw new Error("Duplicate dish IDs found");
    }

    const dishCounts = new Map();

    for (const dish of dishes) {
        if (!restaurantIds.has(dish.restaurant_id)) {
            throw new Error(
                `Invalid restaurant reference: ${dish.restaurant_id}`
            );
        }

        dishCounts.set(
            dish.restaurant_id,
            (dishCounts.get(dish.restaurant_id) || 0) + 1
        );
    }

    for (const restaurantId of restaurantIds) {
        if (dishCounts.get(restaurantId) !== 25) {
            throw new Error(
                `${restaurantId} does not have exactly 25 dishes`
            );
        }
    }

    console.log("Dataset validation successful.");
};

const seedRestaurants = async (restaurants) => {
    console.log("\nSeeding restaurants...");

    const operations = restaurants.map(restaurant => ({
        updateOne: {
            filter: {
                externalId: restaurant.id
            },

            update: {
                $set: {
                    name: restaurant.name,

                    description: restaurant.description || "",

                    cuisine: [restaurant.cuisine],

                    address: {
                        street: "",
                        city: restaurant.city,
                        state: "",
                        pincode: ""
                    },

                    // GeoJSON requires [longitude, latitude].
                    location: {
                        type: "Point",
                        coordinates: [
                            restaurant.lng,
                            restaurant.lat
                        ]
                    },

                    rating: restaurant.rating,

                    openHours: restaurant.open_hours,

                    priceBand: restaurant.price_band,

                    isOpen: restaurant.is_open,

                    isActive: true
                },

                $setOnInsert: {
                    externalId: restaurant.id
                }
            },

            upsert: true
        }
    }));

    const result = await Restaurant.bulkWrite(
        operations,
        { ordered: true }
    );

    console.log("Restaurants processed:", restaurants.length);
    console.log("Inserted:", result.upsertedCount);
    console.log("Modified:", result.modifiedCount);
};

const seedDishes = async (dishes) => {
    console.log("\nPreparing dish relationships...");

    const restaurantRecords = await Restaurant.find(
        {},
        { _id: 1, externalId: 1 }
    ).lean();

    const restaurantMap = new Map(
        restaurantRecords.map(restaurant => [
            restaurant.externalId,
            restaurant._id
        ])
    );

    const operations = dishes.map(dish => {
        const restaurantObjectId = restaurantMap.get(
            dish.restaurant_id
        );

        if (!restaurantObjectId) {
            throw new Error(
                `Restaurant not found: ${dish.restaurant_id}`
            );
        }

        return {
            updateOne: {
                filter: {
                    externalId: dish.id
                },

                update: {
                    $set: {
                        restaurantExternalId: dish.restaurant_id,

                        restaurant: restaurantObjectId,

                        name: dish.name,

                        price: dish.price,

                        vegType: dish.veg_type,

                        isVegetarian: dish.veg_type === "veg",

                        jainFriendly: dish.jain_friendly,

                        spiceLevel: dish.spice_level,

                        allergens: dish.allergens,

                        preparationTime: dish.prep_minutes,

                        rating: dish.rating,

                        isAvailable: true
                    },

                    $setOnInsert: {
                        externalId: dish.id
                    }
                },

                upsert: true
            }
        };
    });

    console.log("\nSeeding dishes...");

    const result = await Dish.bulkWrite(
        operations,
        { ordered: true }
    );

    console.log("Dishes processed:", dishes.length);
    console.log("Inserted:", result.upsertedCount);
    console.log("Modified:", result.modifiedCount);
};

const verifySeed = async () => {
    console.log("\nVerifying database...");

    const restaurantCount = await Restaurant.countDocuments();
    const dishCount = await Dish.countDocuments();

    const invalidReferences = await Dish.countDocuments({
        restaurant: {
            $nin: await Restaurant.distinct("_id")
        }
    });

    const distribution = await Dish.aggregate([
        {
            $group: {
                _id: "$restaurantExternalId",
                dishCount: { $sum: 1 }
            }
        },
        {
            $match: {
                dishCount: { $ne: 25 }
            }
        }
    ]);

    console.log({
        restaurantCount,
        dishCount,
        invalidReferences,
        restaurantsWithIncorrectDishCount: distribution.length
    });

    if (
        restaurantCount !== 120 ||
        dishCount !== 3000 ||
        invalidReferences !== 0 ||
        distribution.length !== 0
    ) {
        throw new Error("Database verification failed");
    }

    console.log("\nAll database checks passed!");
};

const seedDatabase = async () => {
    try {
        console.log("Starting Twiggy Genie dataset seeding...");

        const restaurants = readJSON("restaurants.json");
        const dishes = readJSON("dishes.json");

        validateDataset(restaurants, dishes);

        await connectDB();

        await seedRestaurants(restaurants);

        await seedDishes(dishes);

        await verifySeed();

        console.log("\nDatabase seeding completed successfully.");

    } catch (error) {
        console.error("\nSeeding failed:", error);

        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
};

seedDatabase();
