const mongoose = require("mongoose");
const crypto = require("crypto");

const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

const {
  validateOrderItemsForUser
} = require("./foodSafetyService");

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const resolveRestaurant = async (restaurantId) => {
  if (!restaurantId || typeof restaurantId !== "string") {
    throw createServiceError("A valid restaurant ID is required.");
  }

  const conditions = [{ externalId: restaurantId }];

  if (mongoose.Types.ObjectId.isValid(restaurantId)) {
    conditions.push({ _id: restaurantId });
  }

  const restaurant = await Restaurant.findOne({
    $or: conditions,
    isActive: true
  });

  if (!restaurant) {
    throw createServiceError(
      "Restaurant not found or unavailable.",
      404
    );
  }

  if (!restaurant.isOpen) {
    throw createServiceError(
      "This restaurant is currently closed and cannot accept orders.",
      409
    );
  }

  return restaurant;
};

const resolveDish = async (dishId, restaurantId) => {
  if (!dishId || typeof dishId !== "string") {
    throw createServiceError("A valid dish ID is required.");
  }

  const conditions = [{ externalId: dishId }];

  if (mongoose.Types.ObjectId.isValid(dishId)) {
    conditions.push({ _id: dishId });
  }

  const dish = await Dish.findOne({
    $or: conditions,
    restaurant: restaurantId,
    isAvailable: true
  });

  if (!dish) {
    throw createServiceError(
      `Dish "${dishId}" was not found, is unavailable, or does not belong to this restaurant.`,
      404
    );
  }

  return dish;
};

const validateDeliveryAddress = (data = {}) => {
  const line1 = String(
    data.line1 || data.street || ""
  ).trim();

  const line2 = String(data.line2 || "").trim();
  const city = String(data.city || "").trim();
  const state = String(data.state || "").trim();
  const pincode = String(data.pincode || "").trim();
  const phone = String(data.phone || "").trim();

  if (!line1 || !city || !state || !pincode || !phone) {
    throw createServiceError(
      "Delivery address requires line 1, city, state, PIN code and phone."
    );
  }

  if (!/^[0-9]{6}$/.test(pincode)) {
    throw createServiceError(
      "Please provide a valid 6-digit PIN code."
    );
  }

  if (phone.length < 10 || phone.length > 20) {
    throw createServiceError(
      "Please provide a valid delivery phone number."
    );
  }

  if (
    line1.length > 200 ||
    line2.length > 200 ||
    city.length > 100 ||
    state.length > 100
  ) {
    throw createServiceError(
      "One or more delivery address fields exceed the allowed length."
    );
  }

  return {
    line1,
    line2,
    street: line1,
    city,
    state,
    pincode,
    phone
  };
};

const buildValidatedOrder = async (userId, orderData = {}) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw createServiceError("Invalid user.", 401);
  }

  if (!orderData.restaurantId) {
    throw createServiceError("Restaurant ID is required.");
  }

  if (
    !Array.isArray(orderData.items) ||
    orderData.items.length === 0
  ) {
    throw createServiceError(
      "An order must contain at least one item."
    );
  }

  if (orderData.items.length > 50) {
    throw createServiceError(
      "An order cannot contain more than 50 different items."
    );
  }

  const paymentMethod = String(
    orderData.paymentMethod || "cash"
  ).toLowerCase();

  if (!["cash", "online"].includes(paymentMethod)) {
    throw createServiceError(
      "Payment method must be cash or online."
    );
  }

  const deliveryAddress = validateDeliveryAddress(
    orderData.deliveryAddress
  );

  await validateOrderItemsForUser(
    userId,
    orderData.items
  );

  const restaurant = await resolveRestaurant(
    String(orderData.restaurantId)
  );

  const quantities = new Map();

  for (const item of orderData.items) {
    const dishId = String(
      item.dishId || item.dish || item.externalId || ""
    ).trim();

    if (!dishId) {
      throw createServiceError(
        "Every order item must contain a dish ID."
      );
    }

    const quantity = Number(item.quantity);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      throw createServiceError(
        "Each dish quantity must be a whole number between 1 and 20."
      );
    }

    const newQuantity =
      (quantities.get(dishId) || 0) + quantity;

    if (newQuantity > 20) {
      throw createServiceError(
        "The maximum quantity of a single dish is 20."
      );
    }

    quantities.set(dishId, newQuantity);
  }

  if (quantities.size > 50) {
    throw createServiceError(
      "An order cannot contain more than 50 different dishes."
    );
  }

  const orderItems = [];
  const mcpItems = [];

  let subtotal = 0;

  for (const [dishId, quantity] of quantities.entries()) {
    const dish = await resolveDish(
      dishId,
      restaurant._id
    );

    const unitPrice = Number(dish.price);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw createServiceError(
        `Invalid price configured for "${dish.name}".`,
        500
      );
    }

    const lineTotal = unitPrice * quantity;

    subtotal += lineTotal;

    orderItems.push({
      dish: dish._id,
      dishExternalId: dish.externalId,
      name: dish.name,
      unitPrice,
      quantity,
      lineTotal
    });

    mcpItems.push({
      dishId: dish.externalId,
      quantity
    });
  }

  if (subtotal < Number(restaurant.minimumOrder || 0)) {
    throw createServiceError(
      `Minimum order amount for this restaurant is ₹${restaurant.minimumOrder}.`,
      400
    );
  }

  const deliveryFee = Number(restaurant.deliveryFee || 0);

  if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
    throw createServiceError(
      "Invalid delivery fee configured for this restaurant.",
      500
    );
  }

  const totalAmount = subtotal + deliveryFee;

  return {
    restaurant,
    orderItems,
    subtotal,
    deliveryFee,
    totalAmount,
    deliveryAddress,
    paymentMethod,

    mcpPayload: {
      restaurantId: restaurant.externalId,
      items: mcpItems,
      deliveryAddress,
      paymentMethod
    }
  };
};

const prepareOrder = async (userId, orderData) => {
  const validated = await buildValidatedOrder(
    userId,
    orderData
  );

  return {
    payload: validated.mcpPayload,

    preview: {
      restaurant: {
        id: validated.restaurant._id,
        externalId: validated.restaurant.externalId,
        name: validated.restaurant.name,
        city: validated.restaurant.address?.city || ""
      },

      items: validated.orderItems.map((item) => ({
        dishId: item.dish,
        externalId: item.dishExternalId,
        name: item.name,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        lineTotal: item.lineTotal
      })),

      subtotal: validated.subtotal,
      deliveryFee: validated.deliveryFee,
      totalAmount: validated.totalAmount,
      deliveryAddress: validated.deliveryAddress,
      paymentMethod: validated.paymentMethod,
      currency: "INR"
    }
  };
};

const createOrder = async (
  userId,
  orderData,
  options = {}
) => {
  const confirmationId = options.confirmationId || null;

  if (
    confirmationId &&
    !mongoose.Types.ObjectId.isValid(confirmationId)
  ) {
    throw createServiceError(
      "Invalid order confirmation reference.",
      400
    );
  }

  if (confirmationId) {
    const existingOrder = await Order.findOne({
      confirmation: confirmationId,
      user: userId
    });

    if (existingOrder) {
      return existingOrder;
    }
  }

  const validated = await buildValidatedOrder(
    userId,
    orderData
  );

  const orderNumber = [
    "TG",
    Date.now(),
    crypto.randomBytes(3).toString("hex").toUpperCase()
  ].join("-");

  try {
    const orderDataToSave = {
      orderNumber,
      user: userId,
      restaurant: validated.restaurant._id,
      restaurantExternalId: validated.restaurant.externalId,

      restaurantSnapshot: {
        name: validated.restaurant.name,
        city: validated.restaurant.address?.city || ""
      },

      items: validated.orderItems,
      subtotal: validated.subtotal,
      deliveryFee: validated.deliveryFee,
      totalAmount: validated.totalAmount,
      deliveryAddress: validated.deliveryAddress,
      status: "pending",
      paymentMethod: validated.paymentMethod,
      paymentStatus: "pending"
    };

    if (confirmationId) {
      orderDataToSave.confirmation = confirmationId;
    }

    return await Order.create(orderDataToSave);
  } catch (error) {
    if (confirmationId && error.code === 11000) {
      const existingOrder = await Order.findOne({
        confirmation: confirmationId,
        user: userId
      });

      if (existingOrder) {
        return existingOrder;
      }
    }

    throw error;
  }
};

// Public status aliases are normalized to the lowercase values
// currently stored in the Order collection.
const normalizeOrderStatus = (status) => {
  const value = String(status || "").trim().toLowerCase();

  const aliases = {
    placed: "pending",
    pending: "pending",
    accepted: "confirmed",
    confirmed: "confirmed",
    preparing: "preparing",
    ready: "ready",
    out_for_delivery: "out_for_delivery",
    delivered: "delivered",
    cancelled: "cancelled",
    canceled: "cancelled"
  };

  return aliases[value] || null;
};

const ACTIVE_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery"
];

const HISTORY_STATUSES = [
  "delivered",
  "cancelled"
];

const getUserOrders = async (userId, query = {}) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw createServiceError("Invalid user.", 401);
  }

  const page = Math.max(
    1,
    Number.parseInt(query.page, 10) || 1
  );

  const limit = Math.min(
    50,
    Math.max(
      1,
      Number.parseInt(query.limit, 10) || 10
    )
  );

  const filter = {
    user: userId
  };

  const conditions = [];
  const group = String(query.group || "").trim().toLowerCase();

  if (group && !["active", "history"].includes(group)) {
    throw createServiceError(
      "Invalid order group. Use active or history."
    );
  }

  if (group === "active") {
    conditions.push({
      status: { $in: ACTIVE_STATUSES }
    });
  }

  if (group === "history") {
    conditions.push({
      status: { $in: HISTORY_STATUSES }
    });
  }

  if (query.status) {
    const normalizedStatus = normalizeOrderStatus(query.status);

    if (!normalizedStatus) {
      throw createServiceError("Invalid order status filter.");
    }

    conditions.push({
      status: normalizedStatus
    });
  }

  if (conditions.length === 1) {
    Object.assign(filter, conditions[0]);
  } else if (conditions.length > 1) {
    filter.$and = conditions;
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Order.countDocuments(filter)
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};


const getOrderById = async (orderId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw createServiceError("Invalid user.", 401);
  }

  if (!orderId || typeof orderId !== "string") {
    throw createServiceError("Invalid order ID.", 400);
  }

  const conditions = [
    { orderNumber: orderId.trim() }
  ];

  if (mongoose.Types.ObjectId.isValid(orderId)) {
    conditions.push({ _id: orderId });
  }

  const order = await Order.findOne({
    user: userId,
    $or: conditions
  });

  if (!order) {
    throw createServiceError("Order not found.", 404);
  }

  return order;
};


const cancelOrder = async (orderId, userId) => {
  const order = await getOrderById(
    orderId,
    userId
  );

  if (!["pending", "confirmed"].includes(order.status)) {
    throw createServiceError(
      "This order can no longer be cancelled.",
      409
    );
  }

  order.status = "cancelled";

  if (order.paymentStatus === "paid") {
    order.paymentStatus = "refunded";
  }

  await order.save();

  return order;
};

module.exports = {
  prepareOrder,
  createOrder,
  getUserOrders,
  getOrderById,
  cancelOrder
};