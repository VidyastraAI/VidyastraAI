const { studentCourses } = require("../Courses/courseProgress");
const AIQuiz = require("../AIQuiz/AIQuizModel");
const Assignment = require("../Assignments/AssignmentsModel");
const Profile = require("../Profile/ProfileModel");

exports.getProgress = async (req, res) => {
    try {
        const studentId = req.user.id;
        
        // Fetch real data
        const [courses, quizzes, assignments, profile] = await Promise.all([
            studentCourses(studentId),
            AIQuiz.find({ studentId, status: "Completed" }).select("subject totalMarks obtainedMarks").lean(),
            Assignment.find({ studentId, status: "Reviewed" }).select("course status marks").lean(),
            Profile.findOne({ studentId }).select("attendance").lean()
        ]);

        const attendance = profile?.attendance ?? null;

        const progressData = courses.map(course => {
            const labels = [course.courseCode, course.courseName].filter(Boolean).map(label => label.trim().toLowerCase());
            const isMatch = subject => typeof subject === "string" && labels.includes(subject.trim().toLowerCase());

            // Calculate Quiz Score for this course
            const courseQuizzes = quizzes.filter(q => isMatch(q.subject));
            let avgQuizScore = null;
            if (courseQuizzes.length > 0) {
                const totalObtained = courseQuizzes.reduce((sum, q) => sum + (q.obtainedMarks || 0), 0);
                const totalMax = courseQuizzes.reduce((sum, q) => sum + (q.totalMarks || 1), 0);
                avgQuizScore = Math.round((totalObtained / totalMax) * 100) || 0;
            }

            // Calculate Assignment Score for this course
            const courseAssignments = assignments.filter(a => isMatch(a.course));
            let avgAssignmentScore = null;
            if (courseAssignments.length > 0) {
                const graded = courseAssignments.filter(a => a.status === "Reviewed");
                if (graded.length > 0) {
                    const totalMarks = graded.reduce((sum, a) => sum + (a.marks || 0), 0);
                    avgAssignmentScore = Math.round(2 * totalMarks / graded.length);
                }
            }

            return {
                courseCode: course.courseCode || course.courseName,
                completionPercentage: course.progress ?? 0,
                attendancePercentage: course.attendance ?? attendance,
                assignmentScore: avgAssignmentScore,
                quizScore: avgQuizScore
            };
        });

        res.status(200).json({
            success: true,
            count: progressData.length,
            data: progressData
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
