
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");

const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (
            !authHeader ||
            !authHeader.startsWith("Bearer ")
        ) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ["HS256"],
                issuer: "twiggy-genie",
                audience: "twiggy-genie-api"
            }
        );

        if (
            typeof decoded.sub !== "string" ||
            !mongoose.isValidObjectId(decoded.sub)
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token"
            });
        }

        // Verify that the user still exists and is active.
        const user = await User.findById(decoded.sub)
            .select("_id isActive");

        if (!user || !user.isActive) {
            return res.status(401).json({
                success: false,
                message: "User account is unavailable"
            });
        }

        // Identity comes only from the verified token.
        req.user = {
            id: user._id.toString()
        };

        next();

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired authentication token"
            });
        }

        next(error);
    }
};

module.exports = {
    authenticate
};
