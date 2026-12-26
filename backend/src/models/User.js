const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
    {
        label: {
            type: String,
            trim: true,
            default: "Home",
            maxlength: 30
        },
        line1: {
            type: String,
            trim: true,
            maxlength: 200
        },
        line2: {
            type: String,
            trim: true,
            maxlength: 200,
            default: ""
        },
        street: {
            type: String,
            trim: true
        },
        city: {
            type: String,
            trim: true,
            maxlength: 100
        },
        state: {
            type: String,
            trim: true,
            maxlength: 100
        },
        pincode: {
            type: String,
            trim: true,
            maxlength: 10
        },
        phone: {
            type: String,
            trim: true,
            maxlength: 20
        },
        isDefault: {
            type: Boolean,
            default: false
        },
        location: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point"
            },
            coordinates: [Number]
        }
    },
    {
        timestamps: true
    }
);

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true
        },

        password: {
            type: String,
            required: true,
            select: false
        },

        phone: {
            type: String,
            trim: true
        },

        diet: {
            type: String,
            enum: ["veg", "jain", "eggetarian", "nonveg"],
            default: "nonveg",
            lowercase: true,
            trim: true
        },

        allergens: {
            type: [String],
            default: []
        },

        city: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },

        budget: {
            type: Number,
            min: 0,
            max: 100000,
            default: 500
        },

        addresses: {
            type: [addressSchema],
            default: []
        },

        // Saved dishes belonging to this user.
        favourites: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Dish"
            }
        ],

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

userSchema.set("toJSON", {
    transform: function (doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("User", userSchema);