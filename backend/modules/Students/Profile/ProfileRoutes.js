const express = require("express");
const router = express.Router();
const { getProfile, updateProfile } = require("./ProfileController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["student"]), getProfile);
router.put("/", protect, authorize(["student"]), updateProfile);

module.exports = router;