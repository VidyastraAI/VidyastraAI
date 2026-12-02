const express = require("express");
const router = express.Router();
const controller = require("./LiveClassController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.post("/push-quiz", protect, authorize(["teacher"]), controller.pushLiveQuiz);
router.get("/active-quizzes", protect, authorize(["teacher"]), controller.getActiveLiveQuizzes);

module.exports = router;
