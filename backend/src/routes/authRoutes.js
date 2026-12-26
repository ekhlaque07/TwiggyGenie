
const express = require("express");

const {
    register,
    login,
    me,
    updateProfile,
    changePassword,
    deleteAccount,
    getAddresses,
    addAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress
} = require("../controllers/authController");

const {
    authenticate
} = require("../middleware/authMiddleware");

const router = express.Router();

// Public routes
router.post("/register", register);
router.post("/login", login);

// Protected profile and account routes
router.get("/me", authenticate, me);
router.patch("/profile", authenticate, updateProfile);
router.patch("/change-password", authenticate, changePassword);
router.delete("/account", authenticate, deleteAccount);

// Protected saved-address routes
router.get("/addresses", authenticate, getAddresses);
router.post("/addresses", authenticate, addAddress);
router.put("/addresses/:addressId", authenticate, updateAddress);
router.patch(
    "/addresses/:addressId/default",
    authenticate,
    setDefaultAddress
);
router.delete(
    "/addresses/:addressId",
    authenticate,
    deleteAddress
);

module.exports = router;
