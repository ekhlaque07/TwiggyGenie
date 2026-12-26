
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({
    path: path.resolve(__dirname, "../.env")
});

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from .env");
}

if (!process.env.MCP_TEST_USER_ID) {
    throw new Error("MCP_TEST_USER_ID is missing from .env");
}

const token = jwt.sign(
    {
        sub: process.env.MCP_TEST_USER_ID
    },
    process.env.JWT_SECRET,
    {
        algorithm: "HS256",
        expiresIn: "1h",
        issuer: "twiggy-genie",
        audience: "twiggy-genie-api"
    }
);

console.log("\nFresh MCP test token generated:\n");
console.log(token);
