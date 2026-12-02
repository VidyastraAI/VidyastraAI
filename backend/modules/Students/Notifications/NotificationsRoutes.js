const express = require("express");
const router = express.Router();
const { getNotifications, markAllRead } = require("./NotificationsController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["student"]), getNotifications);
router.patch("/read", protect, authorize(["student"]), markAllRead);

module.exports = router;
