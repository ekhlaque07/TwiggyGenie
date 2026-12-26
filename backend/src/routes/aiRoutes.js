const express = require("express");
const { authenticate } = require("../middleware/authMiddleware");

const {
  chat,
  getConversations,
  getConversationById,
} = require("../controllers/aiController");

const {
  deleteConversation,
} = require("../controllers/conversationController");

const router = express.Router();

router.use(authenticate);

router.post("/chat", chat);

router.get("/conversations", getConversations);
router.get("/conversations/:id", getConversationById);
router.delete("/conversations/:id", deleteConversation);

module.exports = router;