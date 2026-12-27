const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const Order = require("../models/Order");

const STATUS_MESSAGES = {
  pending: {
    title: "Order placed",
    message: (number) =>
      `Your order ${number} has been placed successfully.`,
  },
  confirmed: {
    title: "Order accepted",
    message: (number) =>
      `Your order ${number} has been accepted by the restaurant.`,
  },
  preparing: {
    title: "Food preparation started",
    message: (number) =>
      `The restaurant is preparing your order ${number}.`,
  },
  ready: {
    title: "Order ready",
    message: (number) =>
      `Your order ${number} is ready.`,
  },
  out_for_delivery: {
    title: "Order out for delivery",
    message: (number) =>
      `Your order ${number} is on its way.`,
  },
  delivered: {
    title: "Order delivered",
    message: (number) =>
      `Your order ${number} has been delivered. Enjoy your meal!`,
  },
  cancelled: {
    title: "Order cancelled",
    message: (number) =>
      `Your order ${number} has been cancelled.`,
  },
};

const syncOrderNotifications = async (userId) => {
  const orders = await Order.find({ user: userId })
    .select("_id orderNumber status updatedAt")
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();

  for (const order of orders) {
    const status = String(order.status || "").toLowerCase();
    const content = STATUS_MESSAGES[status];

    if (!content) continue;

    const updatedAt = order.updatedAt
      ? new Date(order.updatedAt).getTime()
      : Date.now();

    const orderNumber = order.orderNumber || String(order._id);

    await Notification.updateOne(
      {
        user: userId,
        order: order._id,
        eventKey: `${status}:${updatedAt}`,
      },
      {
        $setOnInsert: {
          user: userId,
          order: order._id,
          eventKey: `${status}:${updatedAt}`,
          type: "order_status",
          title: content.title,
          message: content.message(orderNumber),
          isRead: false,
        },
      },
      { upsert: true }
    );
  }
};

const getNotifications = async (req, res, next) => {
  try {
    const userId = req.user.id;

    await syncOrderNotifications(userId);

    const notifications = await Notification.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("order", "orderNumber status")
      .lean();

    const unreadCount = await Notification.countDocuments({
      user: userId,
      isRead: false,
    });

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: id,
        user: req.user.id,
      },
      { $set: { isRead: true } },
      { returnDocument: "after" }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      notification,
    });
  } catch (error) {
    next(error);
  }
};

const markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        user: req.user.id,
        isRead: false,
      },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};