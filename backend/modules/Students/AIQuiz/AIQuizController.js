const AIQuiz = require("./AIQuizModel");
const Enrollment = require("../Courses/CoursesModel");
const aiClient = require("../../../common/utils/aiClient");
const { createHash } = require("node:crypto");

function quizForStudent(quiz) {
    const data = quiz.toObject();
    if (data.status !== "Completed") {
        data.questions = data.questions.map(({ _id, question, options, marks }) => ({
            _id, question, options, marks
        }));
    }
    return data;
}

function quizResult(quiz, questionIds = quiz.questions.map(question => question.id)) {
    return {
        success: true,
        score: quiz.obtainedMarks,
        totalMarks: quiz.totalMarks,
        correctCount: quiz.questions.filter(question => question.studentAnswer === question.correctAnswer).length,
        questions: quiz.questions.map((question, index) => ({
            _id: questionIds[index],
            correct: question.options.indexOf(question.correctAnswer),
            selected: question.options.indexOf(question.studentAnswer),
            explanation: question.explanation
        }))
    };
}

// Create Quiz
exports.createQuiz = async (req, res) => {
    try {
        const { title, subject, difficulty, questions } = req.body;
        const quiz = await AIQuiz.create({ studentId: req.user.id, title, subject, difficulty, questions });

        res.status(201).json({
            success: true,
            message: "Quiz created successfully.",
            data: quizForStudent(quiz)
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Get All Quizzes
exports.getAllQuizzes = async (req, res) => {
    try {
        if (req.query.summary === "1") {
            const quizzes = await AIQuiz.aggregate([
                { $match: { studentId: req.user.id } }, { $sort: { createdAt: -1 } },
                { $project: { title: 1, subject: 1, difficulty: 1, status: 1, obtainedMarks: 1, totalMarks: 1,
                    updatedAt: 1, questionCount: { $size: { $ifNull: ["$questions", []] } } } }
            ]);
            return res.json({ success: true, data: quizzes });
        }
        const quizzes = await AIQuiz.find({
            studentId: req.user.id
        }).sort({ createdAt: -1 });

        res.json({
            success: true,
            data: quizzes.map(quizForStudent)
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Get Active Live Quizzes
exports.getActiveLiveQuizzes = async (req, res) => {
    try {
        const [courseCodes, attempted] = await Promise.all([
            Enrollment.distinct("courseCode", { status: { $ne: "Completed" }, studentId: req.user.id }),
            AIQuiz.distinct("sourceQuizId", { studentId: req.user.id })
        ]);
        const quizzes = await AIQuiz.find({
            studentId: "LIVE_TEMPLATE",
            subject: { $in: courseCodes },
            _id: { $nin: attempted }
        }).sort({ createdAt: -1 });

        res.json({
            success: true,
            data: quizzes.map(quizForStudent)
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Get Quiz By ID
exports.getQuizById = async (req, res) => {
    try {
        const quiz = await AIQuiz.findOne({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!quiz) {
            return res.status(404).json({
                success: false,
                message: "Quiz not found."
            });
        }

        res.json({
            success: true,
            data: quizForStudent(quiz)
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Submit Quiz
exports.submitQuiz = async (req, res) => {
    const { id } = req.params;
    if (!/^[a-f0-9]{24}$/i.test(id)) {
        return res.status(400).json({ success: false, message: "Invalid quiz ID." });
    }
    const quiz = await AIQuiz.findOne({ _id: id, studentId: { $in: [req.user.id, "LIVE_TEMPLATE"] } });
    if (!quiz) return res.status(404).json({ success: false, message: "Quiz not found." });

    const isLive = quiz.studentId === "LIVE_TEMPLATE";
    const attemptId = isLive
        ? createHash("sha256").update(`${quiz.id}:${req.user.id}`).digest("hex").slice(0, 24)
        : quiz.id;
    if (isLive && !await Enrollment.exists({ status: { $ne: "Completed" }, studentId: req.user.id, courseCode: quiz.subject })) {
        return res.status(404).json({ success: false, message: "Quiz not found." });
    }

    const ids = quiz.questions.map(question => question.id);
    const saved = isLive ? await AIQuiz.findById(attemptId) : quiz;
    if (saved?.status === "Completed") return res.json(quizResult(saved, ids));

    const { answers } = req.body;
    if (!Array.isArray(answers) || answers.length !== quiz.questions.length || !quiz.questions.length
        || answers.some(answer => typeof answer?.questionId !== "string" || typeof answer.studentAnswer !== "string")) {
        return res.status(400).json({ success: false, message: "Answer all quiz questions." });
    }
    const selected = new Map(answers.map(answer => [answer.questionId, answer.studentAnswer]));
    if (quiz.questions.some(question => !question.options.includes(selected.get(question.id)))) {
        return res.status(400).json({ success: false, message: "Choose a valid option for each question." });
    }

    const questions = quiz.questions.map(question => ({
        ...question.toObject(), studentAnswer: selected.get(question.id)
    }));
    const result = {
        questions,
        status: "Completed",
        obtainedMarks: questions.reduce((sum, question) =>
            sum + (question.studentAnswer === question.correctAnswer ? question.marks : 0), 0),
        totalMarks: questions.reduce((sum, question) => sum + question.marks, 0)
    };
    let attempt;
    if (isLive) {
        attempt = await AIQuiz.findOneAndUpdate({ _id: attemptId, studentId: req.user.id }, {
            $setOnInsert: {
                ...result, studentId: req.user.id, sourceQuizId: quiz._id,
                title: quiz.title, subject: quiz.subject, difficulty: quiz.difficulty
            }
        }, { upsert: true, new: true, runValidators: true }).catch(error => {
            if (error.code !== 11000) throw error;
            return AIQuiz.findOne({ _id: attemptId, studentId: req.user.id });
        });
    } else {
        attempt = await AIQuiz.findOneAndUpdate(
            { _id: attemptId, studentId: req.user.id, status: "Pending" },
            result, { new: true, runValidators: true }
        ) || await AIQuiz.findOne({ _id: attemptId, studentId: req.user.id, status: "Completed" });
    }
    if (!attempt) return res.status(409).json({ success: false, message: "Quiz state changed. Reload and try again." });
    res.json(quizResult(attempt, ids));
};

exports.deleteQuiz = async (req, res) => {
    try {

        const quiz = await AIQuiz.findOneAndDelete({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!quiz) {
            return res.status(404).json({
                success: false,
                message: "Quiz not found."
            });
        }

        res.json({
            success: true,
            message: "Quiz deleted successfully."
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Quiz History
exports.quizHistory = async (req, res) => {
    try {

        const history = await AIQuiz.find({
            studentId: req.user.id,
            status: "Completed"
        });

        res.json({
            success: true,
            data: history
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Dynamic AI Quiz Generator using Python FastAPI server & Gemini
exports.generateQuiz = async (req, res) => {
    try {
        const { topic, difficulty } = req.body;
        if (typeof topic !== "string" || !topic.trim() || topic.length > 200 || !["Easy", "Medium", "Hard"].includes(difficulty)) {
            return res.status(400).json({ success: false, message: "Enter a topic and select a difficulty." });
        }

        const quizResponse = await aiClient.request("generate-quiz", { topic, difficulty });
        
        // Save the newly generated quiz to the database
        const quiz = await AIQuiz.create({
            studentId: req.user.id,
            title: quizResponse.title || `${topic} AI Quiz`,
            subject: topic,
            difficulty: difficulty,
            questions: quizResponse.questions.map(q => ({
                question: q.question,
                options: q.options,
                correctAnswer: q.correctAnswer,
                explanation: q.explanation || "No explanation provided.",
                marks: 1
            })),
            totalMarks: quizResponse.questions ? quizResponse.questions.length : 0,
            obtainedMarks: 0,
            status: "Pending"
        });

        res.status(201).json({
            success: true,
            message: "AI Quiz generated successfully.",
            data: quizForStudent(quiz)
        });
    } catch (err) {
        console.error("AI Quiz generation failed:", err.message);
        res.status(err.statusCode || 500).json({
            success: false,
            message: err.statusCode ? err.message : "Failed to generate or save the AI quiz."
        });
    }
};
