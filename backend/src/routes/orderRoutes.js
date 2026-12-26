
const express = require("express");

const { authenticate } = require("../middleware/authMiddleware");

const {
    createOrder,
    getUserOrders,
    getOrderById,
    cancelOrder
} = require("../controllers/orderController");

const router = express.Router();

// Protect every order endpoint.
router.use(authenticate);

router.post("/", createOrder);
router.get("/", getUserOrders);
router.get("/:id", getOrderById);
router.patch("/:id/cancel", cancelOrder);

module.exports = router;
