
const mongoose = require("mongoose");

const User = require("../models/User");
const Dish = require("../models/Dish");

const createServiceError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// All equivalent names resolve to one canonical allergen.
// Individual tree nuts are deliberately grouped conservatively.
const ALLERGEN_ALIASES = {
    peanut: [
        "peanut",
        "peanuts",
        "groundnut",
        "groundnuts"
    ],

    dairy: [
        "dairy",
        "milk",
        "casein",
        "whey",
        "lactose"
    ],

    egg: [
        "egg",
        "eggs"
    ],

    tree_nut: [
        "tree nut",
        "tree nuts",
        "almond",
        "almonds",
        "walnut",
        "walnuts",
        "cashew",
        "cashews",
        "pistachio",
        "pistachios",
        "hazelnut",
        "hazelnuts",
        "pecan",
        "pecans",
        "brazil nut",
        "brazil nuts",
        "macadamia",
        "macadamias"
    ],

    shellfish: [
        "shellfish",
        "prawn",
        "prawns",
        "shrimp",
        "shrimps",
        "crab",
        "crabs",
        "lobster",
        "lobsters",
        "crayfish",
        "crustacean",
        "crustaceans",
        "mussel",
        "mussels",
        "oyster",
        "oysters",
        "clam",
        "clams",
        "scallop",
        "scallops"
    ],

    soy: [
        "soy",
        "soya",
        "soybean",
        "soybeans"
    ],

    gluten: [
        "gluten",
        "wheat",
        "barley",
        "rye",
        "semolina",
        "sooji",
        "rava"
    ]
};

const ALLERGEN_MAP = new Map();

for (const [canonical, aliases] of Object.entries(ALLERGEN_ALIASES)) {
    ALLERGEN_MAP.set(
        canonical.replace(/[^a-z0-9]/g, ""),
        canonical
    );

    for (const alias of aliases) {
        ALLERGEN_MAP.set(
            alias.toLowerCase().replace(/[^a-z0-9]/g, ""),
            canonical
        );
    }
}

const normalizeAllergen = (value) => {
    if (typeof value !== "string") {
        return "";
    }

    const cleaned = value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]/g, "");

    if (!cleaned) {
        return "";
    }

    return ALLERGEN_MAP.get(cleaned) || cleaned;
};

const extractAllergens = (values) => {
    if (values === undefined || values === null) {
        return [];
    }

    const entries = Array.isArray(values)
        ? values
        : [values];

    const result = new Set();

    for (const entry of entries) {
        if (typeof entry !== "string") {
            continue;
        }

        for (const part of entry.split(/[,;|/]+/)) {
            const normalized = normalizeAllergen(part);

            if (normalized) {
                result.add(normalized);
            }
        }
    }

    return [...result];
};

// Conservative ingredient/name detection.
// Word boundaries prevent false matches such as "egg" in "eggplant".
const DISH_NAME_ALLERGEN_PATTERNS = {
    peanut:
        /\b(peanuts?|groundnuts?)\b/i,

    dairy:
        /\b(milk|dairy|casein|whey|lactose|paneer|cheese|butter|cream|ghee|yogurt|curd)\b/i,

    egg:
        /\b(eggs?)\b/i,

    tree_nut:
        /\b(tree[\s_-]*nuts?|almonds?|walnuts?|cashews?|pistachios?|hazelnuts?|pecans?|brazil[\s_-]*nuts?|macadamias?)\b/i,

    shellfish:
        /\b(shellfish|prawns?|shrimps?|crabs?|lobsters?|crayfish|crustaceans?|mussels?|oysters?|clams?|scallops?)\b/i,

    soy:
        /\b(soy|soya|soybeans?)\b/i,

    gluten:
        /\b(gluten|wheat|barley|rye|semolina|sooji|rava)\b/i
};

const getDishAllergens = (dish) => {
    if (!dish) {
        return [];
    }

    const detected = new Set(
        extractAllergens(dish.allergens)
    );

    const searchableText = [
        dish.name,
        dish.category,
        ...(Array.isArray(dish.tags) ? dish.tags : [])
    ]
        .filter((value) => typeof value === "string")
        .join(" ");

    for (const [allergen, pattern] of Object.entries(
        DISH_NAME_ALLERGEN_PATTERNS
    )) {
        if (pattern.test(searchableText)) {
            detected.add(allergen);
        }
    }

    return [...detected];
};

const findAllergenConflicts = (userAllergens, dish) => {
    const normalizedUserAllergens = new Set(
        extractAllergens(userAllergens)
    );

    const dishAllergens = getDishAllergens(dish);

    return dishAllergens.filter((allergen) =>
        normalizedUserAllergens.has(allergen)
    );
};

const validateDishForUser = (user, dish) => {
    if (!user || !dish) {
        throw createServiceError(
            "Unable to validate the user's food preferences.",
            400
        );
    }

    const diet = String(user.diet || "").toLowerCase();
    const vegType = String(dish.vegType || "").toLowerCase();

    const allowedDietTypes = {
        veg: ["veg"],
        jain: ["veg"],
        eggetarian: ["veg", "egg"],
        nonveg: ["veg", "egg", "nonveg"]
    };

    const allowedTypes = allowedDietTypes[diet];

    if (!allowedTypes || !allowedTypes.includes(vegType)) {
        throw createServiceError(
            `This dish does not match the user's ${diet || "unknown"} diet.`,
            400
        );
    }

    if (diet === "jain" && dish.jainFriendly !== true) {
        throw createServiceError(
            "This dish is not marked as Jain-friendly.",
            400
        );
    }

    const matchedAllergens = findAllergenConflicts(
        user.allergens,
        dish
    );

    if (matchedAllergens.length > 0) {
        throw createServiceError(
            `This dish may contain an allergen in the user's profile: ${matchedAllergens.join(", ")}.`,
            400
        );
    }

    return true;
};

const validateOrderItemsForUser = async (userId, items) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw createServiceError("Invalid user.", 401);
    }

    if (!Array.isArray(items) || items.length === 0) {
        throw createServiceError(
            "Order must contain at least one item."
        );
    }

    const user = await User.findOne({
        _id: userId,
        isActive: true
    });

    if (!user) {
        throw createServiceError(
            "User not found or inactive.",
            401
        );
    }

    for (const item of items) {
        const dishIdentifier =
            item.dishId ||
            item.dish ||
            item.externalId;

        if (!dishIdentifier) {
            throw createServiceError(
                "A dish identifier is missing from the order."
            );
        }

        let dish = null;

        if (mongoose.Types.ObjectId.isValid(String(dishIdentifier))) {
            dish = await Dish.findById(dishIdentifier);
        }

        if (!dish) {
            dish = await Dish.findOne({
                externalId: String(dishIdentifier)
            });
        }

        if (!dish) {
            throw createServiceError(
                `Dish not found: ${dishIdentifier}`,
                404
            );
        }

        validateDishForUser(user, dish);
    }

    return true;
};

module.exports = {
    normalizeAllergen,
    extractAllergens,
    getDishAllergens,
    findAllergenConflicts,
    validateDishForUser,
    validateOrderItemsForUser
};
