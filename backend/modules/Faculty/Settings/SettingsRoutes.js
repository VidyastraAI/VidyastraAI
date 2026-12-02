const express = require("express");
const router = express.Router();
const { getAllSettings, getSettingsById, createSettings, updateSettings, deleteSettings } = require("./SettingsController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["teacher"]), getAllSettings);
router.get("/:id", protect, authorize(["teacher"]), getSettingsById);
router.post("/", protect, authorize(["teacher"]), createSettings);
router.put("/", protect, authorize(["teacher"]), updateSettings);
router.delete("/:id", protect, authorize(["teacher"]), deleteSettings);

module.exports = router;