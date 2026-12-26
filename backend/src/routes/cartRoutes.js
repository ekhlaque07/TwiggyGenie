
const express = require("express");

const {
    authenticate
} = require("../middleware/authMiddleware");

const {
    getCart,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart
} = require("../controllers/cartController");

const router = express.Router();

// Every cart endpoint requires authentication.
router.use(authenticate);

router.get("/", getCart);
router.post("/items", addItem);
router.patch("/items/:dishId", updateItemQuantity);
router.delete("/items/:dishId", removeItem);
router.delete("/", clearCart);

module.exports = router;
