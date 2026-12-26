const mongoose = require("mongoose");

const Conversation = require("../models/Conversation");
const cartService = require("../services/cartService");
const orderConfirmationService = require("../services/orderConfirmationService");

const getUserId = (req) =>
  req.user?._id || req.user?.id || req.user?.userId;

const sendError = (res, error) => {
  const statusCode = Number(error.statusCode) || 500;

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "The order could not be processed. Please try again."
        : error.message
  });
};

const getConversation = async (conversationId, userId) => {
  if (!mongoose.isValidObjectId(conversationId)) {
    const error = new Error("Invalid conversation ID.");
    error.statusCode = 400;
    throw error;
  }

  const conversation = await Conversation.findOne({
    _id: conversationId,
    user: userId,
    isArchived: false
  });

  if (!conversation) {
    const error = new Error("Conversation not found.");
    error.statusCode = 404;
    throw error;
  }

  return conversation;
};

const getActivePendingAction = (conversation) => {
  const action = conversation.pendingAction;

  if (!action || action.type !== "place_order") {
    const error = new Error("There is no prepared order in this conversation.");
    error.statusCode = 409;
    throw error;
  }

  if (action.status === "completed") {
    const error = new Error("This order has already been placed.");
    error.statusCode = 409;
    throw error;
  }

  if (action.status !== "awaiting_confirmation") {
    const error = new Error("This order is not awaiting confirmation.");
    error.statusCode = 409;
    throw error;
  }

  if (!action.expiresAt || action.expiresAt <= new Date()) {
    action.status = "expired";
    throw new Error("The order preview has expired. Please prepare it again.");
  }

  const confirmationId = action.payload?.confirmationId;

  if (
    typeof confirmationId !== "string" ||
    confirmationId.length < 32
  ) {
    const error = new Error("The order confirmation ID is missing. Please prepare the order again.");
    error.statusCode = 409;
    throw error;
  }

  return { action, confirmationId };
};

/**
 * POST /api/ai-order/conversations/:id/prepare-order
 *
 * Expected body:
 * {
 *   "items": [{ "dishId": "D0005", "quantity": 2 }],
 *   "deliveryAddress": {
 *     "line1": "...",
 *     "city": "...",
 *     "state": "...",
 *     "pincode": "700001",
 *     "phone": "..."
 *   },
 *   "paymentMethod": "cash"
 * }
 */
const prepareAiOrder = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required."
      });
    }

    const conversation = await getConversation(
      req.params.id,
      userId
    );

    const currentAction = conversation.pendingAction;

    if (
      currentAction &&
      ["awaiting_confirmation", "processing"].includes(
        currentAction.status
      ) &&
      currentAction.expiresAt > new Date()
    ) {
      return res.status(409).json({
        success: false,
        message:
          "There is already an active order preview. Confirm it or let it expire before preparing another order."
      });
    }

    const { items, deliveryAddress, paymentMethod = "cash" } =
      req.body || {};

    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Provide between 1 and 50 order items."
      });
    }

    if (!deliveryAddress || typeof deliveryAddress !== "object") {
      return res.status(400).json({
        success: false,
        message: "A delivery address is required."
      });
    }

    if (!["cash", "online"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment method must be cash or online."
      });
    }

    // Do not overwrite or combine with an existing cart.
    const existingCart = await cartService.getCart(userId);

    if (existingCart.items?.length) {
      return res.status(409).json({
        success: false,
        code: "CART_NOT_EMPTY",
        message:
          "Your cart already contains items. Review or clear your existing cart before preparing this AI order."
      });
    }

    // Validate item structure before adding anything.
    for (const item of items) {
      if (
        !item ||
        typeof item.dishId !== "string" ||
        !item.dishId.trim() ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 20
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Each item must have a dishId and a quantity between 1 and 20."
        });
      }
    }

    try {
      for (const item of items) {
        await cartService.addItem(userId, {
          dishId: item.dishId.trim(),
          quantity: item.quantity
        });
      }
    } catch (error) {
      // The cart was empty before this operation, so remove any
      // partially-added items if preparation fails.
      try {
        await cartService.clearCart(userId);
      } catch (cleanupError) {
        console.error(
          "[AI Order] Partial cart cleanup failed:",
          cleanupError.message
        );
      }

      throw error;
    }

    const confirmation = await orderConfirmationService.createPreview(
      userId,
      {
        deliveryAddress,
        paymentMethod
      }
    );

    conversation.pendingAction = {
      type: "place_order",
      payload: {
        confirmationId: confirmation.confirmationId
      },
      preview: {
        ...confirmation.preview,
        budget: confirmation.budget,
        requiresBudgetApproval: confirmation.requiresBudgetApproval,
        requiresHighValueApproval:
          confirmation.requiresHighValueApproval,
        highValueThreshold: confirmation.highValueThreshold,
        message: confirmation.message
      },
      receipt: null,
      status: "awaiting_confirmation",
      expiresAt: confirmation.expiresAt
    };

    await conversation.save();

    return res.status(200).json({
      success: true,
      message: confirmation.message,
      data: {
        conversationId: conversation._id,
        confirmationId: confirmation.confirmationId,
        expiresAt: confirmation.expiresAt,
        preview: confirmation.preview,
        budget: confirmation.budget,
        requiresBudgetApproval: confirmation.requiresBudgetApproval,
        requiresHighValueApproval:
          confirmation.requiresHighValueApproval,
        highValueThreshold: confirmation.highValueThreshold
      }
    });
  } catch (error) {
    console.error("[AI Order] Preparation failed:", error.message);
    return sendError(res, error);
  }
};

/**
 * POST /api/ai-order/conversations/:id/approve-budget
 */

const approveAiOrderBudget = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required."
      });
    }

    const conversation = await getConversation(
      req.params.id,
      userId
    );

    const { action, confirmationId } =
      getActivePendingAction(conversation);

    const result =
      await orderConfirmationService.approveBudgetOverrun(
        userId,
        confirmationId
      );

    action.preview.budgetApproved = true;

    conversation.markModified("pendingAction.preview");
    await conversation.save();

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    console.error(
      "[AI Order] Budget approval failed:",
      error.message
    );

    return sendError(res, error);
  }
};

const approveAiOrderHighValue = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required."
      });
    }

    const conversation = await getConversation(
      req.params.id,
      userId
    );

    const { action, confirmationId } =
      getActivePendingAction(conversation);

    const result =
      await orderConfirmationService.approveHighValueOrder(
        userId,
        confirmationId
      );

    action.preview.highValueApproved = true;

    conversation.markModified("pendingAction.preview");
    await conversation.save();

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    console.error(
      "[AI Order] High-value approval failed:",
      error.message
    );

    return sendError(res, error);
  }
};

/**
 * POST /api/ai-order/conversations/:id/confirm-order
 *
 * This endpoint is called only after the user explicitly confirms.
 */
const confirmAiOrder = async (req, res) => {
  try {
    const userId = getUserId(req);
    const conversation = await getConversation(req.params.id, userId);

    const { action, confirmationId } =
      getActivePendingAction(conversation);

    // Mark this conversation action as processing to prevent
    // duplicate requests from the same conversation.
    action.status = "processing";
    await conversation.save();

    try {
      const receipt =
        await orderConfirmationService.placeConfirmedOrder(
          userId,
          confirmationId
        );

      conversation.pendingAction.status = "completed";
      conversation.pendingAction.receipt = receipt;
      await conversation.save();

      return res.status(200).json({
        success: true,
        message: receipt.message,
        data: receipt
      });
    } catch (error) {
      // Allow a retry only if the confirmation service did not consume it.
      const OrderConfirmation = require("../models/OrderConfirmation");
      const crypto = require("crypto");

      const tokenHash = crypto
        .createHash("sha256")
        .update(confirmationId)
        .digest("hex");

      const confirmationRecord = await OrderConfirmation.findOne({
        tokenHash,
        user: userId
      }).select("status expiresAt");

      if (
        confirmationRecord?.status === "consumed"
      ) {
        conversation.pendingAction.status = "completed";
      } else if (
        confirmationRecord?.status === "pending" &&
        confirmationRecord.expiresAt > new Date()
      ) {
        conversation.pendingAction.status = "awaiting_confirmation";
      } else {
        conversation.pendingAction.status = "expired";
      }

      await conversation.save();
      throw error;
    }
  } catch (error) {
    console.error("[AI Order] Confirmation failed:", error.message);
    return sendError(res, error);
  }
};

module.exports = {
  prepareAiOrder,
  approveAiOrderBudget,
  approveAiOrderHighValue,
  confirmAiOrder
};