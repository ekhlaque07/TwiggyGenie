
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const User = require("../src/models/User");

export const authenticateMcpRequest = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader?.startsWith("Bearer ")) {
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
            !mongoose.isValidObjectId(decoded.sub) ||
            typeof decoded.exp !== "number"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token"
            });
        }

        const user = await User.findById(decoded.sub)
            .select("_id isActive");

        if (!user || !user.isActive) {
            return res.status(401).json({
                success: false,
                message: "User account is unavailable"
            });
        }

        // The MCP SDK's Node adapter forwards req.auth
        // to tool handlers as ctx.http.authInfo.
        req.auth = {
            token,
            clientId: user._id.toString(),
            scopes: ["mcp"],
            expiresAt: decoded.exp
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
