
const mongoose = require("mongoose");

const PUBLIC_STATUS = {
  pending: "PLACED",
  confirmed: "ACCEPTED",
  preparing: "PREPARING",
  ready: "OUT_FOR_DELIVERY",
  out_for_delivery: "OUT_FOR_DELIVERY",
  delivered: "DELIVERED",
  cancelled: "CANCELLED"
};

const orderItemSchema = new mongoose.Schema(
  {
    dish: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dish",
      required: true
    },
    dishExternalId: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    confirmation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OrderConfirmation"
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true
    },

    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true
    },

    restaurantExternalId: {
      type: String,
      required: true
    },

    restaurantSnapshot: {
      name: { type: String, required: true },
      city: { type: String, required: true }
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "An order must contain at least one item"
      }
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0
    },

    deliveryFee: {
      type: Number,
      default: 0,
      min: 0
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },

    deliveryAddress: {
      line1: { type: String, required: true, trim: true },
      line2: { type: String, default: "", trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, default: "", trim: true },
      pincode: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true }
    },

    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "preparing",
        "ready",
        "out_for_delivery",
        "delivered",
        "cancelled"
      ],
      default: "pending",
      index: true
    },

    paymentMethod: {
      type: String,
      enum: ["cash", "online"],
      required: true
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending"
    }
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ restaurant: 1, status: 1 });
orderSchema.index(
  { confirmation: 1 },
  { unique: true, sparse: true }
);

const formatPublicStatus = (_doc, ret) => {
  if (ret.status) {
    ret.status = PUBLIC_STATUS[ret.status] || ret.status.toUpperCase();
  }

  return ret;
};

orderSchema.set("toJSON", {
  transform: formatPublicStatus
});

orderSchema.set("toObject", {
  transform: formatPublicStatus
});

module.exports = mongoose.model("Order", orderSchema);
