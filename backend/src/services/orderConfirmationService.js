const crypto = require("crypto");

const OrderConfirmation = require("../models/OrderConfirmation");
const Order = require("../models/Order");
const User = require("../models/User");

const cartService = require("./cartService");
const orderService = require("./orderService");

const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
const HIGH_VALUE_THRESHOLD = 2000;
const PROCESSING_LEASE_MS = 60 * 1000;

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const stableStringify = (value) => {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  const keys = Object.keys(value).sort();

  return `{${keys.map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`
  ).join(",")}}`;
};

const getUserBudget = async (userId) => {
  const user = await User.findById(userId)
    .select("budget")
    .lean();

  if (!user) {
    throw createServiceError(
      "Authenticated user profile was not found.",
      404
    );
  }

  const budget = Number(user.budget);

  if (!Number.isFinite(budget) || budget < 0) {
    throw createServiceError(
      "Your profile has an invalid budget. Please update your profile before ordering.",
      500
    );
  }

  return budget;
};

const createFingerprint = (cart) => {
  const contents = {
    cartId: String(cart.id),
    restaurantId: cart.restaurant?._id
      ? String(cart.restaurant._id)
      : null,
    restaurantExternalId: cart.restaurant?.externalId || null,
    version: cart.version,
    items: cart.items
      .map((item) => ({
        dishId: String(item.dishId),
        quantity: item.quantity
      }))
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
  };

  return crypto
    .createHash("sha256")
    .update(stableStringify(contents))
    .digest("hex");
};

const buildOrderData = (cart, options) => {
  if (!cart.restaurant) {
    throw createServiceError(
      "Your cart does not have a restaurant. Add items before previewing."
    );
  }

  if (!cart.items.length) {
    throw createServiceError(
      "Your cart is empty. Add items before previewing."
    );
  }

  if (!options.deliveryAddress) {
    throw createServiceError(
      "A delivery address is required before previewing your order."
    );
  }

  return {
    restaurantId:
      cart.restaurant.externalId ||
      String(cart.restaurant._id),

    items: cart.items.map((item) => ({
      dishId: String(item.dishId),
      quantity: item.quantity
    })),

    deliveryAddress: options.deliveryAddress,
    paymentMethod: options.paymentMethod || "cash"
  };
};

const createPreview = async (userId, options = {}) => {
  const cart = await cartService.getCart(userId);
  const orderData = buildOrderData(cart, options);

  const prepared = await orderService.prepareOrder(
    userId,
    orderData
  );

  const budget = await getUserBudget(userId);
  const totalAmount = Number(prepared.preview.totalAmount);

  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw createServiceError(
      "The calculated order total is invalid.",
      500
    );
  }

  const requiresBudgetApproval = totalAmount > budget;

  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + CONFIRMATION_TTL_MS
  );

  const fingerprint = createFingerprint(cart);

  const confirmation = await OrderConfirmation.create({
    tokenHash,
    user: userId,
    cartVersion: cart.version,
    cartFingerprint: fingerprint,
    payload: prepared.payload,
    preview: prepared.preview,
    highValueApproved: false,
    budgetApproved: false,
    budgetApprovedForTotal: null,
    budgetApprovedAgainstBudget: null,
    status: "pending",
    expiresAt
  });

  const requiresHighValueApproval =
    totalAmount > HIGH_VALUE_THRESHOLD;

  let message =
    "Review this order. It will only be placed after your explicit confirmation.";

  if (requiresBudgetApproval && requiresHighValueApproval) {
    message =
      "This order exceeds your profile budget and ₹2,000. You must separately approve the budget overrun and the high-value order, then explicitly confirm the order.";
  } else if (requiresBudgetApproval) {
    message =
      "This order exceeds your profile budget. Obtain the user's explicit budget-overrun approval, then explicitly confirm the order.";
  } else if (requiresHighValueApproval) {
    message =
      "This order exceeds ₹2,000. Obtain the separate high-value approval, then explicitly confirm the order.";
  }

  return {
    confirmationId: token,
    expiresAt: confirmation.expiresAt,
    preview: prepared.preview,

    budget: {
      profileBudget: budget,
      orderTotal: totalAmount,
      exceedsBudget: requiresBudgetApproval,
      requiresApproval: requiresBudgetApproval
    },

    requiresBudgetApproval,

    requiresHighValueApproval,
    highValueThreshold: HIGH_VALUE_THRESHOLD,

    message
  };
};

const findValidConfirmation = async (userId, token) => {
  if (
    typeof token !== "string" ||
    token.length < 32 ||
    token.length > 200
  ) {
    throw createServiceError(
      "A valid confirmation ID is required.",
      400
    );
  }

  const confirmation = await OrderConfirmation.findOne({
    tokenHash: hashToken(token),
    user: userId,
    status: "pending",
    expiresAt: { $gt: new Date() }
  });

  if (!confirmation) {
    throw createServiceError(
      "Confirmation ID is invalid, expired, already used, or does not belong to this user. Preview the order again.",
      409
    );
  }

  return confirmation;
};

const approveBudgetOverrun = async (userId, token) => {
  const confirmation = await findValidConfirmation(
    userId,
    token
  );

  const budget = await getUserBudget(userId);
  const totalAmount = Number(
    confirmation.preview?.totalAmount
  );

  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw createServiceError(
      "The order preview contains an invalid total.",
      500
    );
  }

  if (totalAmount <= budget) {
    throw createServiceError(
      "This order is within your current profile budget. Budget-overrun approval is not required."
    );
  }

  if (
    confirmation.budgetApproved &&
    confirmation.budgetApprovedForTotal === totalAmount &&
    confirmation.budgetApprovedAgainstBudget === budget
  ) {
    return {
      approved: true,
      profileBudget: budget,
      orderTotal: totalAmount,
      message:
        "Budget-overrun approval has already been recorded for this order total and current profile budget."
    };
  }

  const updated = await OrderConfirmation.findOneAndUpdate(
    {
      _id: confirmation._id,
      user: userId,
      status: "pending",
      expiresAt: { $gt: new Date() }
    },
    {
      $set: {
        budgetApproved: true,
        budgetApprovedForTotal: totalAmount,
        budgetApprovedAgainstBudget: budget
      }
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw createServiceError(
      "Budget approval could not be recorded. Please preview the order again.",
      409
    );
  }

  return {
    approved: true,
    profileBudget: budget,
    orderTotal: totalAmount,
    amountAboveBudget: totalAmount - budget,
    message:
      "Budget-overrun approval has been recorded. This does not place the order. The user must still explicitly confirm the order, and any required high-value approval must also be recorded."
  };
};

const approveHighValueOrder = async (userId, token) => {
  const confirmation = await findValidConfirmation(
    userId,
    token
  );

  if (
    Number(confirmation.preview?.totalAmount || 0) <=
    HIGH_VALUE_THRESHOLD
  ) {
    throw createServiceError(
      "This order does not require high-value approval."
    );
  }

  if (confirmation.highValueApproved) {
    return {
      approved: true,
      message:
        "High-value approval has already been recorded. You may proceed with the normal order confirmation."
    };
  }

  const updated = await OrderConfirmation.findOneAndUpdate(
    {
      _id: confirmation._id,
      user: userId,
      status: "pending",
      highValueApproved: false,
      expiresAt: { $gt: new Date() }
    },
    {
      $set: { highValueApproved: true }
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw createServiceError(
      "The confirmation could not be approved. Please preview the order again.",
      409
    );
  }

  return {
    approved: true,
    message:
      "The additional high-value approval has been recorded. The user must still explicitly confirm the order before placement."
  };
};

const buildOrderResult = (order, alreadyPlaced = false) => ({
  message: alreadyPlaced
    ? "This order was already placed successfully. Returning the existing order."
    : "Order placed successfully.",
  orderId: order._id,
  orderNumber: order.orderNumber,
  status: order.status,
  subtotal: order.subtotal,
  deliveryFee: order.deliveryFee,
  totalAmount: order.totalAmount,
  paymentStatus: order.paymentStatus,
  alreadyPlaced
});

const finalizeConfirmation = async (confirmation, order) => {
  await OrderConfirmation.updateOne(
    {
      _id: confirmation._id,
      user: confirmation.user,
      status: { $in: ["processing", "consumed"] }
    },
    {
      $set: {
        status: "consumed",
        consumedAt: confirmation.consumedAt || new Date(),
        order: order._id
      },
      $unset: {
        processingStartedAt: ""
      }
    }
  );

  return buildOrderResult(order, true);
};

const getOrderForConfirmation = async (confirmation) => {
  return Order.findOne({
    confirmation: confirmation._id,
    user: confirmation.user
  });
};

const placeConfirmedOrder = async (userId, token) => {
  if (
    typeof token !== "string" ||
    token.length < 32 ||
    token.length > 200
  ) {
    throw createServiceError(
      "A valid confirmation ID is required.",
      400
    );
  }

  // Always bind the token to the authenticated user.
  const confirmation = await OrderConfirmation.findOne({
    tokenHash: hashToken(token),
    user: userId
  });

  if (!confirmation) {
    throw createServiceError(
      "Confirmation ID is invalid, expired, already used, or does not belong to this user. Preview the order again.",
      409
    );
  }

  // Idempotent retry after successful placement.
  if (confirmation.status === "consumed") {
    const existingOrder = await getOrderForConfirmation(confirmation);

    if (!existingOrder) {
      throw createServiceError(
        "The confirmation was consumed but its order record could not be found. Please contact support.",
        500
      );
    }

    return buildOrderResult(existingOrder, true);
  }

  // Recover an order created before a previous process crashed.
  if (confirmation.status === "processing") {
    const existingOrder = await getOrderForConfirmation(confirmation);

    if (existingOrder) {
      await finalizeConfirmation(confirmation, existingOrder);
      return buildOrderResult(existingOrder, true);
    }

    const processingCutoff = new Date(
      Date.now() - PROCESSING_LEASE_MS
    );

    if (
      !confirmation.processingStartedAt ||
      confirmation.processingStartedAt > processingCutoff
    ) {
      throw createServiceError(
        "This order is currently being processed. Please retry shortly.",
        409
      );
    }

    if (confirmation.expiresAt <= new Date()) {
      throw createServiceError(
        "This confirmation has expired and no order was created. Please preview the order again.",
        409
      );
    }

    const reclaimed = await OrderConfirmation.findOneAndUpdate(
      {
        _id: confirmation._id,
        user: userId,
        status: "processing",
        processingStartedAt: { $lte: processingCutoff },
        expiresAt: { $gt: new Date() }
      },
      {
        $set: {
          processingStartedAt: new Date()
        }
      },
      { returnDocument: "after" }
    );

    if (!reclaimed) {
      throw createServiceError(
        "This order is currently being processed. Please retry shortly.",
        409
      );
    }

    return createOrderFromClaim(reclaimed);
  }

  if (confirmation.status !== "pending") {
    throw createServiceError(
      "This confirmation is no longer valid. Please preview the order again.",
      409
    );
  }

  if (confirmation.expiresAt <= new Date()) {
    throw createServiceError(
      "Confirmation ID has expired. Please preview the order again.",
      409
    );
  }

  const totalAmount = Number(
    confirmation.preview?.totalAmount || 0
  );

  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw createServiceError(
      "The order preview contains an invalid total.",
      500
    );
  }

  // Keep the high-value approval independent from budget approval.
  if (
    totalAmount > HIGH_VALUE_THRESHOLD &&
    !confirmation.highValueApproved
  ) {
    throw createServiceError(
      "This order exceeds ₹2,000. Obtain the user's separate high-value approval before placing it.",
      403
    );
  }

  // Re-read the user's current profile budget immediately before placement.
  const currentBudget = await getUserBudget(userId);

  const requiresBudgetApproval =
    totalAmount > currentBudget;

  if (requiresBudgetApproval) {
    const approvalMatchesCurrentDetails =
      confirmation.budgetApproved === true &&
      confirmation.budgetApprovedForTotal === totalAmount &&
      confirmation.budgetApprovedAgainstBudget === currentBudget;

    if (!approvalMatchesCurrentDetails) {
      throw createServiceError(
        `This order total of ₹${totalAmount} exceeds your current profile budget of ₹${currentBudget}. Obtain budget-overrun approval for this exact total and current budget before placing the order.`,
        403
      );
    }
  }

  // Re-read cart and reject stale previews.
  const currentCart = await cartService.getCart(userId);
  const currentFingerprint = createFingerprint(currentCart);

  if (
    currentCart.version !== confirmation.cartVersion ||
    currentFingerprint !== confirmation.cartFingerprint
  ) {
    throw createServiceError(
      "Your cart has changed since the preview. Please preview the order again.",
      409
    );
  }

  // Recalculate prices and revalidate food safety and restaurant status.
  const refreshed = await orderService.prepareOrder(
    userId,
    confirmation.payload
  );

  if (
    stableStringify(refreshed.preview) !==
    stableStringify(confirmation.preview)
  ) {
    throw createServiceError(
      "The order details or prices have changed since the preview. Please preview the order again.",
      409
    );
  }

  // Atomically claim the confirmation.
  const claimFilter = {
    _id: confirmation._id,
    user: userId,
    status: "pending",
    expiresAt: { $gt: new Date() }
  };

  if (totalAmount > HIGH_VALUE_THRESHOLD) {
    claimFilter.highValueApproved = true;
  }

  if (requiresBudgetApproval) {
    claimFilter.budgetApproved = true;
    claimFilter.budgetApprovedForTotal = totalAmount;
    claimFilter.budgetApprovedAgainstBudget = currentBudget;
  }

  const claimed = await OrderConfirmation.findOneAndUpdate(
    claimFilter,
    {
      $set: {
        status: "processing",
        processingStartedAt: new Date()
      }
    },
    { returnDocument: "after" }
  );

  if (!claimed) {
    throw createServiceError(
      "This confirmation has already been used or is no longer valid. Please preview the order again if needed.",
      409
    );
  }

  return createOrderFromClaim(claimed);
};

const createOrderFromClaim = async (claimed) => {
  try {
    // The confirmation MongoDB ID is the idempotency key.
    const order = await orderService.createOrder(
      claimed.user,
      claimed.payload,
      {
        confirmationId: claimed._id
      }
    );

    await OrderConfirmation.updateOne(
      {
        _id: claimed._id,
        user: claimed.user,
        status: "processing"
      },
      {
        $set: {
          status: "consumed",
          consumedAt: new Date(),
          order: order._id
        },
        $unset: {
          processingStartedAt: ""
        }
      }
    );

    return buildOrderResult(order, false);
  } catch (error) {
    // Check whether order creation actually succeeded.
    const existingOrder = await getOrderForConfirmation(claimed);

    if (existingOrder) {
      await finalizeConfirmation(claimed, existingOrder);
      return buildOrderResult(existingOrder, true);
    }

    // No order exists. Release the claim so a valid retry is possible.
    await OrderConfirmation.updateOne(
      {
        _id: claimed._id,
        user: claimed.user,
        status: "processing"
      },
      {
        $set: {
          status: "pending"
        },
        $unset: {
          processingStartedAt: ""
        }
      }
    );

    throw error;
  }
};

module.exports = {
  createPreview,
  approveBudgetOverrun,
  approveHighValueOrder,
  placeConfirmedOrder
};