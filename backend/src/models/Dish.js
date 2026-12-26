
const mongoose = require("mongoose");

const dishSchema = new mongoose.Schema(
    {
        // Original dataset ID: D0001, D0002, etc.
        externalId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        // Original restaurant ID for traceability.
        restaurantExternalId: {
            type: String,
            required: true
        },

        // Actual MongoDB relationship.
        restaurant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Restaurant",
            required: true,
            index: true
        },

        name: {
            type: String,
            required: true,
            trim: true,
            index: true
        },

        description: {
            type: String,
            default: ""
        },

        category: {
            type: String,
            default: "Uncategorized"
        },

        price: {
            type: Number,
            required: true,
            min: 0
        },

        vegType: {
            type: String,
            enum: ["veg", "egg", "nonveg"],
            required: true,
            index: true
        },

        isVegetarian: {
            type: Boolean,
            default: false,
            index: true
        },

        isVegan: {
            type: Boolean,
            default: false
        },

        jainFriendly: {
            type: Boolean,
            default: false,
            index: true
        },

        spiceLevel: {
            type: Number,
            min: 0,
            max: 5,
            default: 0
        },

        allergens: [{
            type: String,
            trim: true
        }],

        rating: {
            type: Number,
            min: 0,
            max: 5,
            default: 0
        },

        isAvailable: {
            type: Boolean,
            default: true,
            index: true
        },

        preparationTime: {
            type: Number,
            default: 15,
            min: 1
        },

        image: String,

        tags: [{
            type: String
        }]
    },
    {
        timestamps: true
    }
);

dishSchema.index({
    restaurant: 1,
    isAvailable: 1
});

dishSchema.index({
    restaurant: 1,
    price: 1
});

dishSchema.index({
    name: "text",
    description: "text",
    tags: "text"
});

dishSchema.index({
    vegType: 1,
    jainFriendly: 1,
    spiceLevel: 1
});

module.exports = mongoose.model(
    "Dish",
    dishSchema
);
