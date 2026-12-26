const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        role: {
            type: String,
            enum: ["user", "assistant"],
            required: true
        },
        content: {
            type: String,
            required: true,
            maxlength: 10000
        },
        toolCalls: {
            type: [
                {
                    name: String,
                    success: Boolean
                }
            ],
            default: []
        },
        recommendations: {
            restaurants: {
                type: [mongoose.Schema.Types.Mixed],
                default: []
            },
            dishes: {
                type: [mongoose.Schema.Types.Mixed],
                default: []
            }
        }
    },
    { timestamps: true }
);

const pendingActionSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["place_order", "cancel_order"],
            required: true
        },
        payload: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        preview: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        receipt: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        status: {
            type: String,
            enum: [
                "awaiting_confirmation",
                "processing",
                "completed",
                "rejected",
                "expired"
            ],
            default: "awaiting_confirmation"
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    { _id: false }
);

const pendingOrderConsentSchema = new mongoose.Schema(
    {
        args: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        totalAmount: {
            type: Number,
            required: true
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    { _id: false }
);

const conversationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        title: {
            type: String,
            default: "New conversation",
            trim: true,
            maxlength: 150
        },
        messages: {
            type: [messageSchema],
            default: []
        },
        interactionId: {
            type: String,
            default: null
        },
        modelUsed: {
            type: String,
            default: null
        },
        pendingAction: {
            type: pendingActionSchema,
            default: null
        },

        // Stores the exact order awaiting high-value customer consent.
        pendingOrderConsent: {
            type: pendingOrderConsentSchema,
            default: null
        },

        isArchived: {
            type: Boolean,
            default: false
        }
    },
    { timestamps: true }
);

conversationSchema.index({
    user: 1,
    updatedAt: -1
});

module.exports = mongoose.model("Conversation", conversationSchema);