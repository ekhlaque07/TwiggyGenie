
const dishService = require("../services/dishService");

const getMenu = async (req, res, next) => {
    try {
        const result = await dishService.getMenu(
            req.params.id,
            req.query
        );

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Restaurant menu retrieved successfully",
            restaurant: result.restaurant,
            data: result.dishes,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

const searchDishes = async (req, res, next) => {
    try {
        const result = await dishService.searchDishes(req.query);

        return res.status(200).json({
            success: true,
            message: "Dishes retrieved successfully",
            data: result.dishes,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

const getDishById = async (req, res, next) => {
    try {
        const dish = await dishService.getDishById(req.params.id);

        if (!dish) {
            return res.status(404).json({
                success: false,
                message: "Dish not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: dish
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getMenu,
    searchDishes,
    getDishById
};
