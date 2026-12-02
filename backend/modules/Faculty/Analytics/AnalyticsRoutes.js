const express = require("express");
const router = express.Router();
const { getAnalytics, updateAnalytics } = require("./AnalyticsController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

// GET + UPDATE ANALYTICS
router.get("/", protect, authorize(["teacher"]), getAnalytics);
router.put("/", protect, authorize(["teacher"]), updateAnalytics);

module.exports = router;
