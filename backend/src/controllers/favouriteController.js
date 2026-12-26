const mongoose = require("mongoose");
const User = require("../models/User");
const Dish = require("../models/Dish");

const getFavourites = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id).populate({
            path: "favourites",
            populate: {
                path: "restaurant",
                select: "name address externalId"
            }
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const favourites = (user.favourites || []).filter(Boolean);

        return res.status(200).json({
            success: true,
            count: favourites.length,
            data: favourites
        });
    } catch (error) {
        next(error);
    }
};

const addFavourite = async (req, res, next) => {
    try {
        const { dishId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(dishId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid dish ID."
            });
        }

        const [user, dish] = await Promise.all([
            User.findById(req.user.id),
            Dish.findById(dishId)
        ]);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        if (!dish) {
            return res.status(404).json({
                success: false,
                message: "Dish not found."
            });
        }

        const alreadyFavourite = user.favourites.some(
            (id) => id.toString() === dishId
        );

        if (!alreadyFavourite) {
            user.favourites.push(dish._id);
            await user.save();
        }

        return res.status(200).json({
            success: true,
            message: alreadyFavourite
                ? "Dish is already in your favourites."
                : "Dish added to favourites.",
            data: {
                dishId,
                isFavourite: true
            }
        });
    } catch (error) {
        next(error);
    }
};

const removeFavourite = async (req, res, next) => {
    try {
        const { dishId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(dishId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid dish ID."
            });
        }

        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        user.favourites = user.favourites.filter(
            (id) => id.toString() !== dishId
        );

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Dish removed from favourites.",
            data: {
                dishId,
                isFavourite: false
            }
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getFavourites,
    addFavourite,
    removeFavourite
};