const express = require("express");
const router = express.Router();

const {
    getFavourites,
    addFavourite,
    removeFavourite
} = require("../controllers/favouriteController");

const { authenticate } = require("../middleware/authMiddleware");

const {
    getMenu,
    searchDishes,
    getDishById
} = require("../controllers/dishController");

// ========================================
// FAVOURITES ROUTES
// ========================================

router.get("/favourites", authenticate, getFavourites);

router.post("/favourites/:dishId", authenticate, addFavourite);

router.delete("/favourites/:dishId", authenticate, removeFavourite);


// ========================================
// DISH ROUTES
// ========================================

// Search and list dishes
router.get("/", searchDishes);

// Restaurant menu
router.get("/restaurant/:id/menu", getMenu);

// Alternative restaurant menu URL
router.get("/restaurants/:id/menu", getMenu);

// Get individual dish
router.get("/:id", getDishById);


module.exports = router;