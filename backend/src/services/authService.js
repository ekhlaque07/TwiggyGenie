
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const User = require("../models/User");
const Cart = require("../models/Cart");
const Conversation = require("../models/Conversation");
const OrderConfirmation = require("../models/OrderConfirmation");
const Order = require("../models/Order");

const generateToken = require("../utils/generateToken");

const SALT_ROUNDS = 12;

const createServiceError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const getActiveUser = async (userId) => {
    const user = await User.findById(userId);

    if (!user || !user.isActive) {
        throw createServiceError(
            "User account not found or inactive",
            401
        );
    }

    return user;
};

const validateAddress = (data) => {
    const label = String(data.label || "Home").trim();
    const line1 = String(data.line1 || data.street || "").trim();
    const line2 = String(data.line2 || "").trim();
    const city = String(data.city || "").trim();
    const state = String(data.state || "").trim();
    const pincode = String(data.pincode || "").trim();
    const phone = String(data.phone || "").trim();

    if (!line1 || !city || !state || !pincode || !phone) {
        throw createServiceError(
            "Address line 1, city, state, PIN code and phone are required."
        );
    }

    if (!/^[0-9]{6}$/.test(pincode)) {
        throw createServiceError(
            "Please enter a valid 6-digit PIN code."
        );
    }

    if (phone.length < 10 || phone.length > 20) {
        throw createServiceError(
            "Please enter a valid phone number."
        );
    }

    if (label.length > 30) {
        throw createServiceError(
            "Address label cannot exceed 30 characters."
        );
    }

    if (line1.length > 200 || line2.length > 200) {
        throw createServiceError(
            "Address lines cannot exceed 200 characters."
        );
    }

    return {
        label,
        line1,
        line2,
        street: line1,
        city,
        state,
        pincode,
        phone
    };
};

const formatAddress = (address) => {
    const result = address.toObject
        ? address.toObject()
        : { ...address };

    result.line1 = result.line1 || result.street || "";
    result.line2 = result.line2 || "";
    result.phone = result.phone || "";
    result.isDefault = Boolean(result.isDefault);

    return result;
};

// REGISTER
const registerUser = async ({ name, email, password, phone }) => {
    const existingUser = await User.findOne({ email });

    if (existingUser) {
        throw createServiceError(
            "Email is already registered",
            409
        );
    }

    const hashedPassword = await bcrypt.hash(
        password,
        SALT_ROUNDS
    );

    const user = await User.create({
        name,
        email,
        password: hashedPassword,
        phone
    });

    const token = generateToken(user._id);

    return {
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone
        },
        token
    };
};

// LOGIN
const loginUser = async ({ email, password }) => {
    const user = await User.findOne({ email })
        .select("+password");

    if (!user) {
        throw createServiceError(
            "Invalid email or password",
            401
        );
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.password
    );

    if (!passwordMatches) {
        throw createServiceError(
            "Invalid email or password",
            401
        );
    }

    if (!user.isActive) {
        throw createServiceError(
            "Account is inactive",
            403
        );
    }

    const token = generateToken(user._id);

    return {
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone
        },
        token
    };
};

// GET CURRENT USER
const getCurrentUser = async (userId) => {
    const user = await getActiveUser(userId);

    return {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        addresses: user.addresses.map(formatAddress),
        createdAt: user.createdAt
    };
};

// UPDATE PROFILE NAME
const updateProfile = async (userId, name) => {
    const cleanName = String(name || "").trim();

    if (!cleanName) {
        throw createServiceError("Name is required.");
    }

    if (cleanName.length > 100) {
        throw createServiceError(
            "Name cannot exceed 100 characters."
        );
    }

    const user = await getActiveUser(userId);

    user.name = cleanName;
    await user.save();

    return {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        addresses: user.addresses.map(formatAddress),
        createdAt: user.createdAt
    };
};

// CHANGE PASSWORD
const changePassword = async (
    userId,
    currentPassword,
    newPassword
) => {
    if (!currentPassword || !newPassword) {
        throw createServiceError(
            "Current password and new password are required."
        );
    }

    if (String(newPassword).length < 8) {
        throw createServiceError(
            "New password must contain at least 8 characters."
        );
    }

    if (String(newPassword).length > 128) {
        throw createServiceError(
            "New password cannot exceed 128 characters."
        );
    }

    const user = await User.findById(userId).select("+password");

    if (!user || !user.isActive) {
        throw createServiceError(
            "User account not found or inactive",
            401
        );
    }

    const matches = await bcrypt.compare(
        currentPassword,
        user.password
    );

    if (!matches) {
        throw createServiceError(
            "Your current password is incorrect.",
            401
        );
    }

    const samePassword = await bcrypt.compare(
        newPassword,
        user.password
    );

    if (samePassword) {
        throw createServiceError(
            "Your new password must be different from your current password."
        );
    }

    user.password = await bcrypt.hash(
        newPassword,
        SALT_ROUNDS
    );

    await user.save();

    return {
        message: "Password changed successfully."
    };
};

// PERMANENTLY DELETE ACCOUNT
const deleteAccount = async (userId, password) => {
    if (!password) {
        throw createServiceError(
            "Your password is required to delete your account."
        );
    }

    const user = await User.findById(userId).select("+password");

    if (!user || !user.isActive) {
        throw createServiceError(
            "User account not found or inactive",
            401
        );
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.password
    );

    if (!passwordMatches) {
        throw createServiceError(
            "Incorrect password. Your account has not been deleted.",
            401
        );
    }

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            // Remove private and temporary account data.
            await Cart.deleteMany(
                { user: userId },
                { session }
            );

            await Conversation.deleteMany(
                { user: userId },
                { session }
            );

            await OrderConfirmation.deleteMany(
                { user: userId },
                { session }
            );

            // Preserve financial/order history while removing
            // the deleted account reference and delivery PII.
            await Order.updateMany(
                { user: userId },
                {
                    $set: {
                        user: null,
                        deliveryAddress: {
                            line1: "Deleted account",
                            line2: "",
                            city: "Unavailable",
                            state: "",
                            pincode: "000000",
                            phone: "0000000000"
                        }
                    },
                    $unset: {
                        confirmation: ""
                    }
                },
                { session }
            );

            await User.deleteOne(
                { _id: userId },
                { session }
            );
        });

        return {
            message: "Your account has been permanently deleted."
        };
    } finally {
        await session.endSession();
    }
};

// GET SAVED ADDRESSES
const getSavedAddresses = async (userId) => {
    const user = await getActiveUser(userId);

    return user.addresses.map(formatAddress);
};

// ADD SAVED ADDRESS
const addSavedAddress = async (userId, addressData) => {
    const user = await getActiveUser(userId);

    if (user.addresses.length >= 20) {
        throw createServiceError(
            "You can save a maximum of 20 addresses."
        );
    }

    const validatedAddress = validateAddress(addressData);

    const shouldBeDefault =
        user.addresses.length === 0 ||
        Boolean(addressData.isDefault);

    if (shouldBeDefault) {
        user.addresses.forEach((address) => {
            address.isDefault = false;
        });
    }

    user.addresses.push({
        ...validatedAddress,
        isDefault: shouldBeDefault
    });

    await user.save();

    const savedAddress = user.addresses[
        user.addresses.length - 1
    ];

    return formatAddress(savedAddress);
};

// UPDATE SAVED ADDRESS
const updateSavedAddress = async (
    userId,
    addressId,
    addressData
) => {
    const user = await getActiveUser(userId);

    const address = user.addresses.id(addressId);

    if (!address) {
        throw createServiceError(
            "Saved address not found.",
            404
        );
    }

    const validatedAddress = validateAddress(addressData);

    if (Boolean(addressData.isDefault)) {
        user.addresses.forEach((item) => {
            item.isDefault = false;
        });

        address.isDefault = true;
    }

    Object.assign(address, validatedAddress);

    await user.save();

    return formatAddress(address);
};

// SET DEFAULT ADDRESS
const setDefaultAddress = async (userId, addressId) => {
    const user = await getActiveUser(userId);

    const address = user.addresses.id(addressId);

    if (!address) {
        throw createServiceError(
            "Saved address not found.",
            404
        );
    }

    user.addresses.forEach((item) => {
        item.isDefault = item._id.equals(address._id);
    });

    await user.save();

    return formatAddress(address);
};

// DELETE SAVED ADDRESS
const deleteSavedAddress = async (userId, addressId) => {
    const user = await getActiveUser(userId);

    const address = user.addresses.id(addressId);

    if (!address) {
        throw createServiceError(
            "Saved address not found.",
            404
        );
    }

    const wasDefault = address.isDefault;

    address.deleteOne();

    if (wasDefault && user.addresses.length > 0) {
        user.addresses[0].isDefault = true;
    }

    await user.save();

    return {
        message: "Address deleted successfully."
    };
};

module.exports = {
    registerUser,
    loginUser,
    getCurrentUser,
    updateProfile,
    changePassword,
    deleteAccount,
    getSavedAddresses,
    addSavedAddress,
    updateSavedAddress,
    setDefaultAddress,
    deleteSavedAddress
};
