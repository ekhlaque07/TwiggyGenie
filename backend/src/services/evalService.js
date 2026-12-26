
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const generateToken = require("../utils/generateToken");

const SALT_ROUNDS = 12;

const createEvalUser = async ({
    diet,
    allergens,
    city,
    budget
}) => {
    // Unique internal identity for every evaluation request.
    const email = `eval-${crypto.randomUUID()}@twiggy-genie.local`;

    // The evaluation account does not need a user-known password.
    const randomPassword = crypto.randomBytes(32).toString("hex");

    const hashedPassword = await bcrypt.hash(
        randomPassword,
        SALT_ROUNDS
    );

    const normalizedAllergens = [
        ...new Set(
            allergens.map((item) => item.trim().toLowerCase())
        )
    ];

    const user = await User.create({
        name: "Twiggy Evaluation User",
        email,
        password: hashedPassword,
        diet,
        allergens: normalizedAllergens,
        city: city.trim(),
        budget,
        isActive: true
    });

    const token = generateToken(user._id);

    return { token };
};

module.exports = {
    createEvalUser
};
