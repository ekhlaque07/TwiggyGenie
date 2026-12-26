
const mongoose = require("mongoose");

const restaurantSchema = new mongoose.Schema(
    {
        // Original dataset ID: R001, R002, etc.
        externalId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            default: ""
        },

        cuisine: [{
            type: String,
            trim: true
        }],

        address: {
            street: {
                type: String,
                default: ""
            },
            city: {
                type: String,
                required: true,
                index: true
            },
            state: {
                type: String,
                default: ""
            },
            pincode: {
                type: String,
                default: ""
            }
        },

        location: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point"
            },
            coordinates: {
                type: [Number],
                required: true,
                validate: {
                    validator: function (value) {
                        return (
                            value.length === 2 &&
                            value[0] >= -180 &&
                            value[0] <= 180 &&
                            value[1] >= -90 &&
                            value[1] <= 90
                        );
                    },
                    message: "Invalid geographic coordinates"
                }
            }
        },

        rating: {
            type: Number,
            min: 0,
            max: 5,
            default: 0
        },

        openHours: {
            type: String,
            default: ""
        },

        priceBand: {
            type: Number,
            min: 1,
            max: 4,
            default: 1
        },

        deliveryTime: {
            min: {
                type: Number,
                default: 20
            },
            max: {
                type: Number,
                default: 45
            }
        },

        deliveryFee: {
            type: Number,
            min: 0,
            default: 0
        },

        minimumOrder: {
            type: Number,
            min: 0,
            default: 0
        },

        isOpen: {
            type: Boolean,
            default: true,
            index: true
        },

        isActive: {
            type: Boolean,
            default: true,
            index: true
        },

        image: String
    },
    {
        timestamps: true
    }
);

restaurantSchema.index({
    location: "2dsphere"
});

restaurantSchema.index({
    name: "text",
    cuisine: "text",
    description: "text"
});

restaurantSchema.index({
    "address.city": 1,
    isOpen: 1,
    rating: -1
});

module.exports = mongoose.model(
    "Restaurant",
    restaurantSchema
);
