const express = require("express");
const router = express.Router();
const controller = require("./AITutorController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

// AI Endpoint
router.post("/ask", protect, authorize(["student"]), controller.askAI);

// Chat
router.post("/", protect, authorize(["student"]), controller.createChat);
router.post("/:id/message", protect, authorize(["student"]), controller.sendMessage);

// History
router.get("/history", protect, authorize(["student"]), controller.getHistory);
router.get("/current", protect, authorize(["student"]), controller.getCurrent);

// CRUD
router.get("/:id", protect, authorize(["student"]), controller.getConversation);
router.delete("/:id", protect, authorize(["student"]), controller.deleteConversation);

module.exports = router;
