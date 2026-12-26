
const mongoose = require("mongoose");

const Cart = require("../models/Cart");
const User = require("../models/User");
const Dish = require("../models/Dish");
const Restaurant = require("../models/Restaurant");

const {
    validateDishForUser
} = require("./foodSafetyService");

const createServiceError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const getActiveUser = async (userId) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw createServiceError("Invalid user.", 401);
    }

    const user = await User.findOne({
        _id: userId,
        isActive: true
    }).select("_id name email diet allergens city budget isActive");

    if (!user) {
        throw createServiceError(
            "User not found or inactive.",
            401
        );
    }

    return user;
};

const resolveDish = async (dishId) => {
    if (!dishId || typeof dishId !== "string") {
        throw createServiceError("A valid dish ID is required.");
    }

    const conditions = [{ externalId: dishId }];

    if (mongoose.Types.ObjectId.isValid(dishId)) {
        conditions.push({ _id: dishId });
    }

    const dish = await Dish.findOne({
        $or: conditions
    });

    if (!dish) {
        throw createServiceError("Dish not found.", 404);
    }

    return dish;
};

const validateRestaurantForCart = async (dish) => {
    const restaurant = await Restaurant.findOne({
        _id: dish.restaurant,
        isActive: true
    });

    if (!restaurant) {
        throw createServiceError(
            "This restaurant is currently unavailable.",
            409
        );
    }

    if (!restaurant.isOpen) {
        throw createServiceError(
            "This restaurant is currently closed.",
            409
        );
    }

    if (!dish.isAvailable) {
        throw createServiceError(
            "This dish is currently unavailable.",
            409
        );
    }

    return restaurant;
};

const getOrCreateCart = async (userId) => {
    let cart = await Cart.findOne({ user: userId });

    if (cart) {
        return cart;
    }

    try {
        return await Cart.create({
            user: userId,
            restaurant: null,
            items: [],
            version: 0
        });
    } catch (error) {
        if (error.code === 11000) {
            return Cart.findOne({ user: userId });
        }

        throw error;
    }
};

const formatCart = async (cart) => {
    const populatedCart = await Cart.findById(cart._id)
        .populate({
            path: "restaurant",
            select: "externalId name city image deliveryFee minimumOrder isOpen"
        })
        .populate({
            path: "items.dish",
            select: "externalId name category price image vegType jainFriendly allergens isAvailable preparationTime"
        });

    const items = (populatedCart?.items || [])
        .filter((item) => item.dish)
        .map((item) => {
            const dish = item.dish;
            const quantity = item.quantity;
            const unitPrice = Number(dish.price);

            return {
                dishId: dish._id,
                externalId: dish.externalId,
                name: dish.name,
                category: dish.category,
                image: dish.image,
                vegType: dish.vegType,
                jainFriendly: dish.jainFriendly,
                allergens: dish.allergens || [],
                isAvailable: dish.isAvailable,
                quantity,
                unitPrice,
                lineTotal: unitPrice * quantity
            };
        });

    const subtotal = items.reduce(
        (total, item) => total + item.lineTotal,
        0
    );

    return {
        id: populatedCart._id,
        restaurant: populatedCart.restaurant || null,
        items,
        itemCount: items.reduce(
            (total, item) => total + item.quantity,
            0
        ),
        subtotal,
        version: populatedCart.version,
        updatedAt: populatedCart.updatedAt
    };
};

const getCart = async (userId) => {
    await getActiveUser(userId);

    const cart = await getOrCreateCart(userId);

    return formatCart(cart);
};

const addItem = async (userId, { dishId, quantity = 1 }) => {
    const user = await getActiveUser(userId);

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 20
    ) {
        throw createServiceError(
            "Quantity must be a whole number between 1 and 20."
        );
    }

    const dish = await resolveDish(dishId);

    // IMPORTANT: The correct argument order is user, dish.
    validateDishForUser(user, dish);

    const restaurant = await validateRestaurantForCart(dish);

    const cart = await getOrCreateCart(userId);

    if (
        cart.restaurant &&
        cart.restaurant.toString() !== restaurant._id.toString()
    ) {
        throw createServiceError(
            "Your cart already contains items from another restaurant. Clear your cart before adding items from this restaurant.",
            409
        );
    }

    const existingItem = cart.items.find(
        (item) => item.dish.toString() === dish._id.toString()
    );

    if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;

        if (newQuantity > 20) {
            throw createServiceError(
                "You can add a maximum of 20 units of a dish."
            );
        }

        existingItem.quantity = newQuantity;
    } else {
        cart.items.push({
            dish: dish._id,
            quantity
        });
    }

    cart.restaurant = restaurant._id;
    cart.version += 1;

    await cart.save();

    return formatCart(cart);
};

const updateItemQuantity = async (
    userId,
    dishId,
    quantity
) => {
    const user = await getActiveUser(userId);

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 20
    ) {
        throw createServiceError(
            "Quantity must be a whole number between 1 and 20."
        );
    }

    const dish = await resolveDish(dishId);

    // IMPORTANT: The correct argument order is user, dish.
    validateDishForUser(user, dish);

    await validateRestaurantForCart(dish);

    const cart = await Cart.findOne({ user: userId });

    if (!cart) {
        throw createServiceError("Your cart is empty.", 404);
    }

    const item = cart.items.find(
        (entry) => entry.dish.toString() === dish._id.toString()
    );

    if (!item) {
        throw createServiceError(
            "This dish is not in your cart.",
            404
        );
    }

    item.quantity = quantity;
    cart.version += 1;

    await cart.save();

    return formatCart(cart);
};

const removeItem = async (userId, dishId) => {
    await getActiveUser(userId);

    const dish = await resolveDish(dishId);

    const cart = await Cart.findOne({ user: userId });

    if (!cart) {
        throw createServiceError("Your cart is empty.", 404);
    }

    const originalLength = cart.items.length;

    cart.items = cart.items.filter(
        (item) => item.dish.toString() !== dish._id.toString()
    );

    if (cart.items.length === originalLength) {
        throw createServiceError(
            "This dish is not in your cart.",
            404
        );
    }

    if (cart.items.length === 0) {
        cart.restaurant = null;
    }

    cart.version += 1;

    await cart.save();

    return formatCart(cart);
};

const clearCart = async (userId) => {
    await getActiveUser(userId);

    const cart = await getOrCreateCart(userId);

    cart.items = [];
    cart.restaurant = null;
    cart.version += 1;

    await cart.save();

    return formatCart(cart);
};

module.exports = {
    getCart,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart
};
