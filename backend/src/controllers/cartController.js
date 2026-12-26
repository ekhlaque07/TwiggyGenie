
const cartService = require("../services/cartService");

// GET /api/cart
const getCart = async (req, res, next) => {
    try {
        const cart = await cartService.getCart(req.user.id);

        res.status(200).json({
            success: true,
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/cart/items
const addItem = async (req, res, next) => {
    try {
        const { dishId, quantity } = req.body;

        const cart = await cartService.addItem(
            req.user.id,
            {
                dishId,
                quantity: quantity === undefined ? 1 : quantity
            }
        );

        res.status(200).json({
            success: true,
            message: "Item added to cart.",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/cart/items/:dishId
const updateItemQuantity = async (req, res, next) => {
    try {
        const cart = await cartService.updateItemQuantity(
            req.user.id,
            req.params.dishId,
            req.body.quantity
        );

        res.status(200).json({
            success: true,
            message: "Cart quantity updated.",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/cart/items/:dishId
const removeItem = async (req, res, next) => {
    try {
        const cart = await cartService.removeItem(
            req.user.id,
            req.params.dishId
        );

        res.status(200).json({
            success: true,
            message: "Item removed from cart.",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/cart
const clearCart = async (req, res, next) => {
    try {
        const cart = await cartService.clearCart(req.user.id);

        res.status(200).json({
            success: true,
            message: "Cart cleared.",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getCart,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart
};
