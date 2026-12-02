const Enrollment = require("../Courses/CoursesModel");
const Quiz = require("../AIQuiz/AIQuizModel");
const Profile = require("../Profile/ProfileModel");
const Lecture = require("../LectureLibrary/LectureLibraryModel");

exports.getDashboard = async (req, res) => {
    try {

        const studentId = req.user.id;
        const [courses, quizzes, profile] = await Promise.all([
            Enrollment.find({ studentId, status: { $ne: 'Completed' } }).select("courseCode watchedLectures").lean(),
            Quiz.find({ studentId, status: "Completed" }).select("obtainedMarks").lean(),
            Profile.findOne({ studentId }).select("attendance").lean()
        ]);
        const visible = await Lecture.distinct("_id", { courseCode: { $in: courses.map(course => course.courseCode) }, published: { $ne: false } });
        const watched = new Set(courses.flatMap(course => (course.watchedLectures || []).map(String)));
        const dashboard = { studentId, attendance: profile?.attendance ?? null, subjectsEnrolled: courses.length,
            quizPoints: quizzes.reduce((sum, quiz) => sum + (quiz.obtainedMarks || 0), 0),
            lectureProgress: visible.length ? Math.round(100 * visible.filter(id => watched.has(String(id))).length / visible.length) : 0 };

        res.status(200).json({
            success: true,
            data: dashboard
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
