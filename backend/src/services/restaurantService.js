
const mongoose = require("mongoose");
const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

const escapeRegex = (value) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const fail = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
};

const toNumber = (value, fieldName) => {
    if (value === undefined || value === null || value === "") {
        return undefined;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        fail(`${fieldName} must be a valid number.`);
    }

    return number;
};

// --------------------------------------------------
// Canonical allergen normalization
// --------------------------------------------------

const ALLERGEN_ALIASES = {
    peanut: [
        "peanut",
        "peanuts",
        "groundnut",
        "groundnuts"
    ],

    dairy: [
        "milk",
        "dairy",
        "casein",
        "whey",
        "lactose"
    ],

    egg: [
        "egg",
        "eggs"
    ],

    almond: [
        "almond",
        "almonds"
    ],

    walnut: [
        "walnut",
        "walnuts"
    ],

    cashew: [
        "cashew",
        "cashews"
    ],

    soy: [
        "soy",
        "soya",
        "soybean",
        "soybeans"
    ],

    gluten: [
        "gluten",
        "wheat"
    ]
};

const ALLERGEN_CANONICAL_MAP = new Map();

for (const [canonical, aliases] of Object.entries(ALLERGEN_ALIASES)) {
    for (const alias of aliases) {
        ALLERGEN_CANONICAL_MAP.set(alias, canonical);
    }
}

const normalizeAllergen = (value) => {
    const normalized = String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    if (!normalized) {
        return "";
    }

    return ALLERGEN_CANONICAL_MAP.get(normalized) ?? normalized;
};

// Supports:
// ["peanut", "milk"]
// ["peanuts, milk"]
// "peanuts; milk"
// "peanuts | milk"
const extractCanonicalAllergens = (values) => {
    const entries = Array.isArray(values)
        ? values
        : values === undefined || values === null
            ? []
            : [values];

    const result = new Set();

    for (const entry of entries) {
        const parts = String(entry ?? "").split(/[,;|/]+/);

        for (const part of parts) {
            const normalized = normalizeAllergen(part);

            if (normalized) {
                result.add(normalized);
            }
        }
    }

    return [...result];
};

// --------------------------------------------------
// Restaurant lookup
// --------------------------------------------------

const getRestaurantById = async (id) => {
    const conditions = [{ externalId: id }];

    if (mongoose.isValidObjectId(id)) {
        conditions.push({
            _id: new mongoose.Types.ObjectId(id)
        });
    }

    return Restaurant.findOne({
        $or: conditions,
        isActive: true
    }).lean();
};

// --------------------------------------------------
// Location and ETA helpers
// --------------------------------------------------

const getCoordinates = (latitude, longitude) => {
    const lat = toNumber(latitude, "customerLatitude");
    const lon = toNumber(longitude, "customerLongitude");

    if (lat === undefined && lon === undefined) {
        return null;
    }

    if (lat === undefined || lon === undefined) {
        fail(
            "Both customerLatitude and customerLongitude are required."
        );
    }

    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        fail("Customer coordinates are outside valid geographic limits.");
    }

    return {
        latitude: lat,
        longitude: lon
    };
};

// Haversine distance in kilometres.
// GeoJSON coordinates are stored as [longitude, latitude].
const calculateDistanceKm = (customer, restaurant) => {
    const coordinates = restaurant?.location?.coordinates;

    if (
        !Array.isArray(coordinates) ||
        coordinates.length !== 2
    ) {
        return null;
    }

    const [restaurantLongitude, restaurantLatitude] = coordinates;

    if (
        !Number.isFinite(restaurantLongitude) ||
        !Number.isFinite(restaurantLatitude)
    ) {
        return null;
    }

    const toRadians = (degrees) => degrees * (Math.PI / 180);

    const earthRadiusKm = 6371;

    const lat1 = toRadians(customer.latitude);
    const lat2 = toRadians(restaurantLatitude);

    const deltaLat = toRadians(
        restaurantLatitude - customer.latitude
    );

    const deltaLon = toRadians(
        restaurantLongitude - customer.longitude
    );

    const a =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(deltaLon / 2) ** 2;

    const centralAngle =
        2 * Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
        );

    return earthRadiusKm * centralAngle;
};

const calculateEta = (restaurant, customer, preparationTime) => {
    const existingMin = Number(
        restaurant.deliveryTime?.min ?? 20
    );

    const existingMax = Number(
        restaurant.deliveryTime?.max ?? 45
    );

    if (!customer || preparationTime === null) {
        return {
            min: existingMin,
            max: existingMax,
            source: "restaurant_estimate"
        };
    }

    const distanceKm = calculateDistanceKm(
        customer,
        restaurant
    );

    if (distanceKm === null) {
        return {
            min: existingMin,
            max: existingMax,
            source: "restaurant_estimate"
        };
    }

    // Approximate road distance using a 1.3 multiplier.
    // Assumed average travel speed: 20 km/h.
    const estimatedRoadDistanceKm = distanceKm * 1.3;

    const travelMinutes = Math.ceil(
        (estimatedRoadDistanceKm / 20) * 60
    );

    const calculatedMinutes =
        Number(preparationTime) + travelMinutes;

    return {
        min: Math.max(existingMin, calculatedMinutes),
        max: Math.max(existingMax, calculatedMinutes),
        source: "calculated_estimate"
    };
};

// --------------------------------------------------
// Dish filtering and restaurant aggregation
// --------------------------------------------------

const getMatchingDishInformation = async (restaurantIds, filters) => {
    const {
        vegType,
        jainFriendly,
        minDishPrice,
        maxDishPrice,
        allergens
    } = filters;

    const excludedAllergens = extractCanonicalAllergens(allergens);

    const hasDishFilters =
        vegType !== undefined ||
        jainFriendly === true ||
        minDishPrice !== undefined ||
        maxDishPrice !== undefined ||
        excludedAllergens.length > 0;

    const dishes = await Dish.find({
        restaurant: { $in: restaurantIds },
        isAvailable: true
    })
        .select(
            "restaurant price preparationTime vegType jainFriendly allergens"
        )
        .lean();

    const matchingDishes = dishes.filter((dish) => {
        if (
            vegType &&
            !vegType.includes(dish.vegType)
        ) {
            return false;
        }

        if (
            jainFriendly === true &&
            dish.jainFriendly !== true
        ) {
            return false;
        }

        if (
            minDishPrice !== undefined &&
            dish.price < minDishPrice
        ) {
            return false;
        }

        if (
            maxDishPrice !== undefined &&
            dish.price > maxDishPrice
        ) {
            return false;
        }

        // Normalize both user exclusions and dataset allergens.
        // Any canonical overlap makes the dish unsafe.
        const dishAllergens = extractCanonicalAllergens(
            dish.allergens
        );

        const containsExcludedAllergen =
            excludedAllergens.some((allergen) =>
                dishAllergens.includes(allergen)
            );

        if (containsExcludedAllergen) {
            return false;
        }

        return true;
    });

    const information = new Map();

    for (const dish of matchingDishes) {
        const restaurantId = dish.restaurant.toString();

        const current = information.get(restaurantId);

        const preparationTime = Number(
            dish.preparationTime ?? 15
        );

        if (!current) {
            information.set(restaurantId, {
                minimumDishPrice: dish.price,
                minimumPreparationTime: preparationTime,
                matchingDishCount: 1
            });

            continue;
        }

        current.minimumDishPrice = Math.min(
            current.minimumDishPrice,
            dish.price
        );

        current.minimumPreparationTime = Math.min(
            current.minimumPreparationTime,
            preparationTime
        );

        current.matchingDishCount += 1;
    }

    // Without dish filters, restaurants need not be excluded
    // merely because they have no available menu items.
    return {
        information,
        hasDishFilters,
        excludedAllergens
    };
};

// --------------------------------------------------
// Restaurant search
// --------------------------------------------------

const searchRestaurants = async (query = {}) => {
    const {
        search,
        city,
        cuisine,
        minRating,
        maxPriceBand,
        isOpen,
        sort = "rating",
        page = 1,
        limit = 10
    } = query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1
    ) {
        fail("page must be a positive integer.");
    }

    if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 50
    ) {
        fail("limit must be between 1 and 50.");
    }

    const minimumRating = toNumber(minRating, "minRating");

    const maximumPriceBand = toNumber(
        maxPriceBand,
        "maxPriceBand"
    );

    const minimumDishPrice = toNumber(
        query.minDishPrice,
        "minDishPrice"
    );

    const maximumDishPrice = toNumber(
        query.maxDishPrice,
        "maxDishPrice"
    );

    const maximumEta = toNumber(
        query.maxEta,
        "maxEta"
    );

    const maximumDistance = toNumber(
        query.maxDistanceKm,
        "maxDistanceKm"
    );

    if (
        minimumRating !== undefined &&
        (minimumRating < 0 || minimumRating > 5)
    ) {
        fail("minRating must be between 0 and 5.");
    }

    if (
        maximumPriceBand !== undefined &&
        (
            !Number.isInteger(maximumPriceBand) ||
            maximumPriceBand < 1 ||
            maximumPriceBand > 4
        )
    ) {
        fail("maxPriceBand must be between 1 and 4.");
    }

    if (
        minimumDishPrice !== undefined &&
        minimumDishPrice < 0
    ) {
        fail("minDishPrice cannot be negative.");
    }

    if (
        maximumDishPrice !== undefined &&
        maximumDishPrice < 0
    ) {
        fail("maxDishPrice cannot be negative.");
    }

    if (
        minimumDishPrice !== undefined &&
        maximumDishPrice !== undefined &&
        minimumDishPrice > maximumDishPrice
    ) {
        fail("minDishPrice cannot exceed maxDishPrice.");
    }

    if (
        maximumEta !== undefined &&
        maximumEta <= 0
    ) {
        fail("maxEta must be greater than zero.");
    }

    if (
        maximumDistance !== undefined &&
        maximumDistance <= 0
    ) {
        fail("maxDistanceKm must be greater than zero.");
    }

    const customer = getCoordinates(
        query.customerLatitude,
        query.customerLongitude
    );

    if (maximumDistance !== undefined && !customer) {
        fail(
            "Customer coordinates are required when maxDistanceKm is used."
        );
    }

    const filter = {
        isActive: true
    };

    if (search) {
        const regex = new RegExp(
            escapeRegex(String(search)),
            "i"
        );

        filter.$or = [
            { name: regex },
            { description: regex },
            { cuisine: regex }
        ];
    }

    if (city) {
        filter["address.city"] = new RegExp(
            `^${escapeRegex(String(city))}$`,
            "i"
        );
    }

    if (cuisine) {
        filter.cuisine = new RegExp(
            escapeRegex(String(cuisine)),
            "i"
        );
    }

    if (minimumRating !== undefined) {
        filter.rating = {
            $gte: minimumRating
        };
    }

    if (maximumPriceBand !== undefined) {
        filter.priceBand = {
            $lte: maximumPriceBand
        };
    }

    if (isOpen !== undefined) {
        filter.isOpen =
            isOpen === true || isOpen === "true";
    }

    const restaurants = await Restaurant.find(filter).lean();

    const restaurantIds = restaurants.map(
        (restaurant) => restaurant._id
    );

    const dishResult = await getMatchingDishInformation(
        restaurantIds,
        {
            vegType: query.vegType,
            jainFriendly:
                query.jainFriendly === true ||
                query.jainFriendly === "true",
            minDishPrice: minimumDishPrice,
            maxDishPrice: maximumDishPrice,
            allergens: query.allergens
        }
    );

    let results = restaurants
        .filter((restaurant) => {
            if (!dishResult.hasDishFilters) {
                return true;
            }

            return dishResult.information.has(
                restaurant._id.toString()
            );
        })
        .map((restaurant) => {
            const dishInformation =
                dishResult.information.get(
                    restaurant._id.toString()
                );

            const preparationTime =
                dishInformation?.minimumPreparationTime ?? null;

            const distanceKm = customer
                ? calculateDistanceKm(customer, restaurant)
                : null;

            const eta = calculateEta(
                restaurant,
                customer,
                preparationTime
            );

            return {
                ...restaurant,

                distanceKm:
                    distanceKm === null
                        ? null
                        : Number(distanceKm.toFixed(2)),

                estimatedDeliveryTime: eta,

                minimumMatchingDishPrice:
                    dishInformation?.minimumDishPrice ?? null,

                matchingDishCount:
                    dishInformation?.matchingDishCount ?? null
            };
        });

    if (maximumDistance !== undefined) {
        results = results.filter(
            (restaurant) =>
                restaurant.distanceKm !== null &&
                restaurant.distanceKm <= maximumDistance
        );
    }

    if (maximumEta !== undefined) {
        results = results.filter(
            (restaurant) =>
                restaurant.estimatedDeliveryTime.max <= maximumEta
        );
    }

    const sortOptions = {
        rating: (a, b) => b.rating - a.rating,

        price_low: (a, b) => a.priceBand - b.priceBand,

        price_high: (a, b) => b.priceBand - a.priceBand,

        name: (a, b) => a.name.localeCompare(b.name),

        distance: (a, b) =>
            (a.distanceKm ?? Infinity) -
            (b.distanceKm ?? Infinity)
    };

    const sortFunction = sortOptions[sort];

    if (!sortFunction) {
        fail("Invalid restaurant sort option.");
    }

    results.sort((a, b) => {
        const primary = sortFunction(a, b);

        if (primary !== 0) {
            return primary;
        }

        return b.rating - a.rating;
    });

    const total = results.length;
    const skip = (currentPage - 1) * pageSize;

    const paginatedRestaurants = results.slice(
        skip,
        skip + pageSize
    );

    return {
        restaurants: paginatedRestaurants,

        pagination: {
            total,
            page: currentPage,
            limit: pageSize,
            totalPages: Math.ceil(total / pageSize),
            hasNextPage:
                skip + paginatedRestaurants.length < total,
            hasPreviousPage: currentPage > 1
        }
    };
};

const getRestaurantDetails = async (id) => {
    return getRestaurantById(id);
};

module.exports = {
    searchRestaurants,
    getRestaurantDetails,

    // Exported for direct verification of production allergen rules.
    normalizeAllergen,
    extractCanonicalAllergens,
    getMatchingDishInformation
};
