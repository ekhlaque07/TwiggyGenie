
const express = require("express");

const {
    searchRestaurants,
    getRestaurantDetails
} = require("../controllers/restaurantController");

const {
    getMenu
} = require("../controllers/dishController");

const router = express.Router();

// GET /api/restaurants
router.get("/", searchRestaurants);

// GET /api/restaurants/:id/menu
router.get("/:id/menu", getMenu);

// GET /api/restaurants/:id
router.get("/:id", getRestaurantDetails);

module.exports = router;
