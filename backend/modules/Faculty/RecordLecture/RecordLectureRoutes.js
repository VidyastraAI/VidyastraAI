const express = require("express");
const router = express.Router();
const { getAllRecordings, getRecordingById, startRecording, stopRecording, deleteRecording } = require("./RecordLectureController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["teacher"]), getAllRecordings);
router.get("/:id", protect, authorize(["teacher"]), getRecordingById);
router.post("/start", protect, authorize(["teacher"]), startRecording);
router.put("/stop/:id", protect, authorize(["teacher"]), stopRecording);
router.delete("/:id", protect, authorize(["teacher"]), deleteRecording);

module.exports = router;