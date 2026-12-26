const express = require("express");

const { authenticate } = require("../middleware/authMiddleware");

const {
  prepareAiOrder,
  approveAiOrderBudget,
  approveAiOrderHighValue,
  confirmAiOrder
} = require("../controllers/aiOrderController");

const router = express.Router();

router.use(authenticate);

router.post(
  "/conversations/:id/prepare-order",
  prepareAiOrder
);

router.post(
  "/conversations/:id/approve-budget",
  approveAiOrderBudget
);

router.post(
  "/conversations/:id/approve-high-value",
  approveAiOrderHighValue
);

router.post(
  "/conversations/:id/confirm-order",
  confirmAiOrder
);

module.exports = router;