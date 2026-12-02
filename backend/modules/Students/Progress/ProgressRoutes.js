const express = require("express");
const router = express.Router();
const { getProgress } = require("./ProgressController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["student"]), getProgress);

module.exports = router;