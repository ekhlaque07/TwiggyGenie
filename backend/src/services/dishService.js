
const mongoose = require("mongoose");

const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

const {
    extractAllergens,
    getDishAllergens
} = require("./foodSafetyService");

const escapeRegex = (value) =>
    String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getRestaurant = async (id) => {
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

const normalizeFilters = (query = {}) => ({
    vegType: query.vegType,
    jainFriendly:
        query.jainFriendly === true ||
        query.jainFriendly === "true",
    minPrice: query.minPrice === undefined
        ? undefined
        : Number(query.minPrice),
    maxPrice: query.maxPrice === undefined
        ? undefined
        : Number(query.maxPrice),
    maxSpiceLevel: query.maxSpiceLevel === undefined
        ? undefined
        : Number(query.maxSpiceLevel),
    allergens: extractAllergens(query.allergens)
});

const validatePagination = (page, limit) => {
    const currentPage = Number(page ?? 1);
    const pageSize = Number(limit ?? 20);

    if (!Number.isInteger(currentPage) || currentPage < 1) {
        throw new Error("page must be a positive integer.");
    }

    if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 50
    ) {
        throw new Error("limit must be between 1 and 50.");
    }

    return { currentPage, pageSize };
};

const matchesSafetyAndFilters = (dish, filters) => {
    const allowedTypes = filters.vegType === undefined
        ? null
        : Array.isArray(filters.vegType)
            ? filters.vegType
            : [filters.vegType];

    if (
        allowedTypes &&
        !allowedTypes.includes(dish.vegType)
    ) {
        return false;
    }

    if (
        filters.jainFriendly &&
        dish.jainFriendly !== true
    ) {
        return false;
    }

    if (
        filters.minPrice !== undefined &&
        dish.price < filters.minPrice
    ) {
        return false;
    }

    if (
        filters.maxPrice !== undefined &&
        dish.price > filters.maxPrice
    ) {
        return false;
    }

    if (
        filters.maxSpiceLevel !== undefined &&
        Number(dish.spiceLevel ?? 0) > filters.maxSpiceLevel
    ) {
        return false;
    }

    const dishAllergens = getDishAllergens(dish);

    const hasAllergenConflict = filters.allergens.some(
        (allergen) => dishAllergens.includes(allergen)
    );

    if (hasAllergenConflict) {
        return false;
    }

    return true;
};

const sortDishes = (dishes, sort) => {
    const sortOptions = {
        name: (a, b) => a.name.localeCompare(b.name),
        price_low: (a, b) => a.price - b.price,
        price_high: (a, b) => b.price - a.price,
        rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0)
    };

    const sortFunction = sortOptions[sort || "name"];

    if (!sortFunction) {
        throw new Error("Invalid dish sort option.");
    }

    return [...dishes].sort(sortFunction);
};

const paginate = (dishes, page, limit) => {
    const { currentPage, pageSize } = validatePagination(
        page,
        limit
    );

    const total = dishes.length;
    const skip = (currentPage - 1) * pageSize;

    return {
        dishes: dishes.slice(skip, skip + pageSize),
        pagination: {
            total,
            page: currentPage,
            limit: pageSize,
            totalPages: Math.ceil(total / pageSize)
        }
    };
};

const getMenu = async (restaurantId, query = {}) => {
    const restaurant = await getRestaurant(restaurantId);

    if (!restaurant) {
        return null;
    }

    const filters = normalizeFilters(query);

    const databaseFilter = {
        restaurant: restaurant._id,
        isAvailable: true
    };

    if (query.search) {
        databaseFilter.name = {
            $regex: escapeRegex(query.search),
            $options: "i"
        };
    }

    const allDishes = await Dish.find(databaseFilter).lean();

    const safeDishes = allDishes.filter((dish) =>
        matchesSafetyAndFilters(dish, filters)
    );

    const sorted = sortDishes(
        safeDishes,
        query.sort || "name"
    );

    return {
        restaurant,
        ...paginate(
            sorted,
            query.page ?? 1,
            query.limit ?? 50
        )
    };
};

const searchDishes = async (query = {}) => {
    const filters = normalizeFilters(query);

    const databaseFilter = {
        isAvailable: true
    };

    if (query.search) {
        databaseFilter.name = {
            $regex: escapeRegex(query.search),
            $options: "i"
        };
    }

    if (query.restaurantId) {
        const restaurant = await getRestaurant(
            query.restaurantId
        );

        if (!restaurant) {
            return {
                dishes: [],
                pagination: {
                    total: 0,
                    page: Number(query.page ?? 1),
                    limit: Number(query.limit ?? 20),
                    totalPages: 0
                }
            };
        }

        databaseFilter.restaurant = restaurant._id;
    }

    const allDishes = await Dish.find(databaseFilter)
        .populate(
            "restaurant",
            "externalId name address.city rating isOpen"
        )
        .lean();

    const safeDishes = allDishes.filter((dish) =>
        matchesSafetyAndFilters(dish, filters)
    );

    const sorted = [...safeDishes].sort(
        (a, b) => (b.rating ?? 0) - (a.rating ?? 0)
    );

    return paginate(
        sorted,
        query.page ?? 1,
        query.limit ?? 20
    );
};

const getDishById = async (id) => {
    const conditions = [{ externalId: id }];

    if (mongoose.isValidObjectId(id)) {
        conditions.push({
            _id: new mongoose.Types.ObjectId(id)
        });
    }

    return Dish.findOne({
        $or: conditions
    })
        .populate(
            "restaurant",
            "externalId name address.city isOpen"
        )
        .lean();
};

module.exports = {
    getMenu,
    searchDishes,
    getDishById,
    normalizeAllergen: require("./foodSafetyService").normalizeAllergen,
    extractAllergens
};
