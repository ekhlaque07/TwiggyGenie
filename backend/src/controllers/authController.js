
const authService = require("../services/authService");

const {
    registerSchema,
    loginSchema
} = require("../validators/authValidator");

const register = async (req, res, next) => {
    try {
        const validatedData = registerSchema.parse(req.body);
        const result = await authService.registerUser(validatedData);

        res.status(201).json({
            success: true,
            message: "Registration successful",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const login = async (req, res, next) => {
    try {
        const validatedData = loginSchema.parse(req.body);
        const result = await authService.loginUser(validatedData);

        res.status(200).json({
            success: true,
            message: "Login successful",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const me = async (req, res, next) => {
    try {
        const user = await authService.getCurrentUser(req.user.id);

        res.status(200).json({
            success: true,
            data: { user }
        });
    } catch (error) {
        next(error);
    }
};

const updateProfile = async (req, res, next) => {
    try {
        const user = await authService.updateProfile(
            req.user.id,
            req.body.name
        );

        res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            data: { user }
        });
    } catch (error) {
        next(error);
    }
};

const changePassword = async (req, res, next) => {
    try {
        const result = await authService.changePassword(
            req.user.id,
            req.body.currentPassword,
            req.body.newPassword
        );

        res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

const deleteAccount = async (req, res, next) => {
    try {
        const result = await authService.deleteAccount(
            req.user.id,
            req.body.password
        );

        res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

const getAddresses = async (req, res, next) => {
    try {
        const addresses = await authService.getSavedAddresses(req.user.id);

        res.status(200).json({
            success: true,
            data: addresses
        });
    } catch (error) {
        next(error);
    }
};

const addAddress = async (req, res, next) => {
    try {
        const address = await authService.addSavedAddress(
            req.user.id,
            req.body
        );

        res.status(201).json({
            success: true,
            message: "Address saved successfully.",
            data: address
        });
    } catch (error) {
        next(error);
    }
};

const updateAddress = async (req, res, next) => {
    try {
        const address = await authService.updateSavedAddress(
            req.user.id,
            req.params.addressId,
            req.body
        );

        res.status(200).json({
            success: true,
            message: "Address updated successfully.",
            data: address
        });
    } catch (error) {
        next(error);
    }
};

const setDefaultAddress = async (req, res, next) => {
    try {
        const address = await authService.setDefaultAddress(
            req.user.id,
            req.params.addressId
        );

        res.status(200).json({
            success: true,
            message: "Default address updated.",
            data: address
        });
    } catch (error) {
        next(error);
    }
};

const deleteAddress = async (req, res, next) => {
    try {
        const result = await authService.deleteSavedAddress(
            req.user.id,
            req.params.addressId
        );

        res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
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
};
