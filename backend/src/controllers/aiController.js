const mongoose = require("mongoose");

const Conversation = require("../models/Conversation");

const getAccessToken = (req) => {
  const authorization = req.headers.authorization || "";

  if (!authorization.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  return token || null;
};

// Convert recommendation records into an explicit customer-safe shape.
const safeRecommendation = (item, type) => {
  if (!item || typeof item !== "object") return null;

  const id = item._id?.toString();

  if (!id || !mongoose.isValidObjectId(id)) return null;

  if (type === "restaurant") {
    return {
      _id: id,
      externalId: item.externalId,
      name: item.name,
      city: item.city,
      cuisine: Array.isArray(item.cuisine) ? item.cuisine : [],
      rating: item.rating,
      priceBand: item.priceBand,
      deliveryTime: item.deliveryTime,
      deliveryFee: item.deliveryFee,
      minimumOrder: item.minimumOrder,
      isOpen: item.isOpen,
      image: item.image || "",
    };
  }

  const restaurant = item.restaurant
    ? safeRecommendation(item.restaurant, "restaurant")
    : null;

  return {
    _id: id,
    externalId: item.externalId,
    name: item.name,
    category: item.category,
    price: item.price,
    image: item.image || "",
    vegType: item.vegType,
    jainFriendly: item.jainFriendly,
    spiceLevel: item.spiceLevel,
    allergens: Array.isArray(item.allergens) ? item.allergens : [],
    rating: item.rating,
    preparationTime: item.preparationTime,
    isAvailable: item.isAvailable,
    restaurant,
  };
};

const sanitizeRecommendations = (recommendations = {}) => ({
  restaurants: (recommendations.restaurants || [])
    .map((item) => safeRecommendation(item, "restaurant"))
    .filter(Boolean)
    .slice(0, 12),

  dishes: (recommendations.dishes || [])
    .map((item) => safeRecommendation(item, "dish"))
    .filter(Boolean)
    .slice(0, 20),
});

// Return only the safe fields returned by the MCP place_order tool.
const sanitizeOrderReceipt = (receipt) => {
  if (!receipt || typeof receipt !== "object") {
    return null;
  }

  if (
    typeof receipt.orderNumber !== "string" ||
    !receipt.orderNumber.trim() ||
    typeof receipt.status !== "string"
  ) {
    return null;
  }

  return {
    orderNumber: receipt.orderNumber,
    status: receipt.status,
    subtotal: Number(receipt.subtotal),
    deliveryFee: Number(receipt.deliveryFee),
    totalAmount: Number(receipt.totalAmount),
    paymentStatus: receipt.paymentStatus,
  };
};

/*
 * Return only customer-safe conversation data.
 * Never expose Gemini interaction IDs or stored order payloads.
 */
const sanitizeConversation = (conversation) => {
  const data = conversation.toObject
    ? conversation.toObject()
    : conversation;

  return {
    _id: data._id,
    title: data.title,

    messages: (data.messages || []).map((message) => ({
      _id: message._id,
      role: message.role,
      content: message.content,

      toolCalls: (message.toolCalls || []).map((call) => ({
        name: call.name,
        success: Boolean(call.success),
      })),

      recommendations: sanitizeRecommendations(
        message.recommendations
      ),

      createdAt: message.createdAt,
    })),

    pendingAction: data.pendingAction
      ? {
          type: data.pendingAction.type,
          preview: data.pendingAction.preview,
          receipt: sanitizeOrderReceipt(
            data.pendingAction.receipt
          ),
          status: data.pendingAction.status,
          expiresAt: data.pendingAction.expiresAt,
        }
      : null,

    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

/*
 * POST /api/ai/chat
 */
const chat = async (req, res) => {
  let conversation;

  try {
    const { message, conversationId } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "A message is required.",
      });
    }

    const customerMessage = message.trim();

    if (customerMessage.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 5000 characters.",
      });
    }

    const accessToken = getAccessToken(req);

    if (!accessToken) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
    }

    let isNewConversation = false;

    if (conversationId) {
      if (!mongoose.isValidObjectId(conversationId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      conversation = await Conversation.findOne({
        _id: conversationId,
        user: req.user.id,
        isArchived: false,
      });

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }

      if (conversation.pendingAction?.status === "processing") {
        return res.status(409).json({
          success: false,
          message:
            "An order action is currently being processed. Please check your order history before continuing.",
        });
      }

      if (
        conversation.pendingAction?.status === "awaiting_confirmation" &&
        conversation.pendingAction.expiresAt <= new Date()
      ) {
        conversation.pendingAction.status = "expired";
        await conversation.save();
      }
    } else {
      conversation = new Conversation({
        user: req.user.id,
        title: customerMessage.slice(0, 60),
      });

      // Must exist before prepare_order can access the conversation.
      await conversation.save();

      isNewConversation = true;
    }

    const { runAiTurn } = await import(
      "../services/aiAgentService.mjs"
    );

    const result = await runAiTurn({
      message: customerMessage,
      accessToken,
      userId: req.user.id,
      conversationId: conversation._id.toString(),
      previousInteractionId: conversation.interactionId || null,
      preferredModel: conversation.modelUsed || null,
    });

    if (!result || !result.success) {
      throw new Error("AI agent could not complete the request.");
    }

    if (typeof result.reply !== "string" || !result.reply.trim()) {
      throw new Error("AI agent returned an invalid response.");
    }

    const recommendations = sanitizeRecommendations(
      result.recommendations
    );

    conversation.messages.push(
      {
        role: "user",
        content: customerMessage,
      },
      {
        role: "assistant",
        content: result.reply,

        toolCalls: (result.toolCalls || []).map((call) => ({
          name: call.name,
          success: Boolean(call.success),
        })),

        recommendations,
      }
    );

    conversation.interactionId = result.interactionId;
    conversation.modelUsed = result.modelUsed;

    await conversation.save();

    return res.status(isNewConversation ? 201 : 200).json({
      success: true,
      message: result.reply,
      conversation: sanitizeConversation(conversation),
      modelUsed: result.modelUsed,
      recommendations,
    });
  } catch (error) {
    console.error("[AI Chat Error]", error.message);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(503).json({
      success: false,
      message:
        "The AI assistant is temporarily unavailable. Please try again.",
    });
  }
};

/*
 * GET /api/ai/conversations
 */
const getConversations = async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    const filter = {
      user: req.user.id,
      isArchived: false,
    };

    const skip = (page - 1) * limit;

    const [conversations, total] = await Promise.all([
      Conversation.find(filter)
        .select(
          "title messages.role messages.content pendingAction.type pendingAction.preview pendingAction.receipt pendingAction.status pendingAction.expiresAt createdAt updatedAt"
        )
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Conversation.countDocuments(filter),
    ]);

    const results = conversations.map((item) => {
      const messages = item.messages || [];

      const lastMessage = messages.length
        ? messages[messages.length - 1]
        : null;

      return {
        _id: item._id,
        title: item.title,

        lastMessage: lastMessage
          ? {
              role: lastMessage.role,
              content: lastMessage.content,
            }
          : null,

        pendingAction: item.pendingAction
          ? {
              type: item.pendingAction.type,
              preview: item.pendingAction.preview,
              receipt: sanitizeOrderReceipt(
                item.pendingAction.receipt
              ),
              status: item.pendingAction.status,
              expiresAt: item.pendingAction.expiresAt,
            }
          : null,

        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      conversations: results,

      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: skip + results.length < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/*
 * GET /api/ai/conversations/:id
 */
const getConversationById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID.",
      });
    }

    const conversation = await Conversation.findOne({
      _id: id,
      user: req.user.id,
      isArchived: false,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    return res.status(200).json({
      success: true,
      conversation: sanitizeConversation(conversation),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  chat,
  getConversations,
  getConversationById,
};