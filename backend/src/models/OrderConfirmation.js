const mongoose = require("mongoose");

const orderConfirmationSchema = new mongoose.Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    cartVersion: {
      type: Number,
      required: true
    },

    cartFingerprint: {
      type: String,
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

    highValueApproved: {
      type: Boolean,
      default: false
    },

    budgetApproved: {
      type: Boolean,
      default: false
    },

    budgetApprovedForTotal: {
      type: Number,
      default: null
    },

    budgetApprovedAgainstBudget: {
      type: Number,
      default: null
    },

    status: {
      type: String,
      enum: ["pending", "processing", "consumed"],
      default: "pending",
      index: true
    },

    expiresAt: {
      type: Date,
      required: true
    },

    processingStartedAt: {
      type: Date,
      default: null
    },

    consumedAt: {
      type: Date,
      default: null
    },

    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Automatically expire unused pending confirmations.
// Processing and consumed records are retained for recovery and audit.
orderConfirmationSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: {
      status: "pending"
    }
  }
);

orderConfirmationSchema.index({
  user: 1,
  status: 1,
  expiresAt: 1
});

module.exports = mongoose.model(
  "OrderConfirmation",
  orderConfirmationSchema
);