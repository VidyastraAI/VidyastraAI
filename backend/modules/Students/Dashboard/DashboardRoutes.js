const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");
const { getDashboard } = require("./DashboardController");

router.get("/", protect, authorize(["student"]), getDashboard);

module.exports = router;