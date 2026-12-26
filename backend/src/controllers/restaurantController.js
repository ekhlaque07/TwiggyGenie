
const restaurantService = require("../services/restaurantService");

const searchRestaurants = async (req, res, next) => {
    try {
        const result = await restaurantService.searchRestaurants(
            req.query
        );

        res.status(200).json({
            success: true,
            message: "Restaurants retrieved successfully",
            data: result.restaurants,
            pagination: result.pagination
        });

    } catch (error) {
        next(error);
    }
};

const getRestaurantDetails = async (req, res, next) => {
    try {
        const restaurant =
            await restaurantService.getRestaurantDetails(
                req.params.id
            );

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        res.status(200).json({
            success: true,
            data: restaurant
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    searchRestaurants,
    getRestaurantDetails
};
