const express = require("express");
const router = express.Router();
const controller = require("./AINotesController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

// CRUD
router.post("/", protect, authorize(["student"]), controller.createNote);
router.get("/", protect, authorize(["student"]), controller.getAllNotes);
router.get("/:id", protect, authorize(["student"]), controller.getNoteById);
router.put("/:id", protect, authorize(["student"]), controller.updateNote);
router.delete("/:id", protect, authorize(["student"]), controller.deleteNote);

// AI APIs
router.post("/summarize", protect, authorize(["student"]), controller.generateSummary);
router.post("/flashcards", protect, authorize(["student"]), controller.generateFlashcards);
router.post("/quiz", protect, authorize(["student"]), controller.generateQuiz);

module.exports = router;