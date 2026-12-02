const express = require("express");
const router = express.Router();
const { getAllConversations, getConversation, createConversation, createAnnouncement, replyConversation, deleteConversation } = require("./MessagesController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.use(protect, authorize(["teacher", "student"]));
router.get("/", getAllConversations);
router.get("/:id", getConversation);
router.post("/", createConversation);
router.post("/announcement", authorize(["teacher"]), createAnnouncement);
router.post("/:id/reply", replyConversation);
router.delete("/:id", authorize(["teacher"]), deleteConversation);

module.exports = router;
