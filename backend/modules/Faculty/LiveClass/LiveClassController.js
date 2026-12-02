const AIQuiz = require("../../Students/AIQuiz/AIQuizModel");
const aiClient = require("../../../common/utils/aiClient");
const findFacultyCourses = require("../../../common/utils/facultyCourses");

exports.pushLiveQuiz = async (req, res) => {
    try {
        const { courseCode, topic, content } = req.body;
        if ([courseCode, topic, content].some(value => typeof value !== "string" || !value.trim())
            || topic.length > 200 || content.length > 12_000) {
            return res.status(400).json({ success: false, message: "courseCode, topic, and content are required." });
        }

        const [course] = await findFacultyCourses(req.user, { code: courseCode });
        if (!course) {
            return res.status(403).json({ success: false, message: "You can publish quizzes only to courses you teach." });
        }

        const quizResponse = await aiClient.request("generate-quiz", {
            topic: `${topic.trim()}\n\nUse these instructor notes as the source material:\n${content.trim()}`,
            difficulty: "Medium"
        });

        // Create a live quiz template in MongoDB
        const liveQuizTemplate = await AIQuiz.create({
            studentId: "LIVE_TEMPLATE",
            title: `Live Lecture Quiz: ${topic}`,
            subject: courseCode,
            difficulty: "Medium",
            questions: quizResponse.questions.map(q => ({
                question: q.question,
                options: q.options,
                correctAnswer: q.correctAnswer,
                explanation: q.explanation || "No explanation provided.",
                marks: 10
            })),
            totalMarks: quizResponse.questions ? quizResponse.questions.length * 10 : 0,
            obtainedMarks: 0,
            status: "Pending"
        });

        res.status(201).json({
            success: true,
            message: "Live quiz pushed to students successfully.",
            data: liveQuizTemplate
        });
    } catch (err) {
        console.error("Failed to push live quiz:", err.message);
        res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : "Could not publish the quiz." });
    }
};

exports.getActiveLiveQuizzes = async (req, res) => {
    try {
        const courses = await findFacultyCourses(req.user);
        const liveQuizzes = await AIQuiz.find({
            studentId: "LIVE_TEMPLATE", subject: { $in: courses.map(course => course.code) }
        }).sort({ createdAt: -1 });
        
        // Map questions to include correct index for frontend
        const mappedLiveQuizzes = liveQuizzes.map(quiz => {
            const quizObj = quiz.toObject();
            if (quizObj.questions) {
                quizObj.questions = quizObj.questions.map(q => ({
                    ...q,
                    correct: q.options.indexOf(q.correctAnswer)
                }));
            }
            return quizObj;
        });

        res.json({
            success: true,
            data: mappedLiveQuizzes
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};
