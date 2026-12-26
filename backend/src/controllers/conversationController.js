const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");

const deleteConversation = async (req, res, next) => {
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

    if (conversation.pendingAction?.status === "processing") {
      return res.status(409).json({
        success: false,
        message:
          "This conversation cannot be deleted while an order is being processed. Check your order history and try again.",
      });
    }

    await Conversation.deleteOne({
      _id: id,
      user: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: "Conversation deleted successfully.",
      conversationId: id,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { deleteConversation };