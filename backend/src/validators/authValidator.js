
const { z } = require("zod");

const registerSchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .max(100),

    email: z.string()
        .trim()
        .email("Enter a valid email address")
        .max(254)
        .transform(value => value.toLowerCase()),

    password: z.string()
        .min(8, "Password must contain at least 8 characters")
        .max(72, "Password cannot exceed 72 bytes")
        .refine(
            value => Buffer.byteLength(value, "utf8") <= 72,
            "Password cannot exceed 72 bytes"
        ),

    phone: z.string()
        .trim()
        .max(20)
        .optional()
}).strict();

const loginSchema = z.object({
    email: z.string()
        .trim()
        .email()
        .max(254)
        .transform(value => value.toLowerCase()),

    password: z.string()
        .min(1)
        .max(72)
}).strict();

module.exports = {
    registerSchema,
    loginSchema
};
