const Assignment = require("../../Students/Assignments/AssignmentsModel");
const { deadlineStatus, withDeadlineStatus } = require('../../Students/Assignments/deadlineStatus');
const teachingAudience = require("../../../common/utils/teachingAudience");
const User = require("../../Auth/userModel");
const findFacultyCourses = require("../../../common/utils/facultyCourses");

async function findOwnedAssignment(req) {
    const courses = await findFacultyCourses(req.user);
    return Assignment.findOne({
        _id: req.params.id,
        course: { $in: courses.map(course => course.code) }
    });
}

// Get All Assignments for logged-in faculty
exports.getAllAssignments = async (req, res) => {
    try {
        const courses = await findFacultyCourses(req.user);
        const courseCodes = courses.map(c => c.code);

        // Find assignments submitted for these courses
        const assignments = await Assignment.find({
            course: { $in: courseCodes },
            status: { $in: req.query.includePending === '1' ? ['Pending', 'Submitted', 'Reviewed'] : ['Submitted', 'Reviewed'] }
        })
            .sort({ createdAt: -1 });

        // Populate student names
        const studentIds = [...new Set(assignments.map(assignment => assignment.studentId))];
        const students = await User.find({ _id: { $in: studentIds } }).select('name').lean();
        const names = new Map(students.map(student => [String(student._id), student.name]));
        const enrichedAssignments = assignments.map(ass => ({
            _id: ass._id, studentName: names.get(ass.studentId) || "Former student",
            course: ass.course, assignmentTitle: ass.title, description: ass.description, submissionText: ass.submissionText,
            submittedFile: ass.submittedFile, submittedDate: ass.status === 'Pending' ? null : ass.submittedAt,
            dueDate: ass.dueDate, deadlineStatus: deadlineStatus(ass),
            status: ass.status === "Reviewed" ? "EVALUATED" : ass.status === "Pending" ? "ASSIGNED" : "PENDING", grade: ass.marks, feedback: ass.feedback
        }));

        return res.status(200).json({
            success: true,
            count: enrichedAssignments.length,
            data: enrichedAssignments
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch assignments."
        });
    }
};

// Create a new Assignment for all students enrolled in a course
exports.createAssignment = async (req, res) => {
    try {
        const { course, title, description, dueDate } = req.body;
        if (typeof course !== "string" || !course.trim() || typeof title !== "string" || !title.trim()
            || typeof dueDate !== "string" || !Number.isFinite(Date.parse(dueDate))) {
            return res.status(400).json({ success: false, message: "Course, title, and dueDate are required." });
        }

        const codes = await teachingAudience(req.user, course, req.body.additionalCourses);

        // Find enrolled students
        const StudentCourse = require("../../Students/Courses/CoursesModel");
        const enrollments = await StudentCourse.find({ courseCode: { $in: codes }, status: { $ne: "Completed" } });
        
        if (enrollments.length === 0) {
            return res.status(400).json({ success: false, message: "No students enrolled in this course." });
        }

        // Create assignment for each student
        const assignmentsToCreate = enrollments.map(enrollment => ({
            studentId: enrollment.studentId,
            course: enrollment.courseCode,
            title: title,
            description: description || "",
            dueDate: new Date(dueDate),
            status: "Pending"
        }));

        await Assignment.insertMany(assignmentsToCreate);

        return res.status(201).json({
            success: true,
            message: `Assignment pushed to ${assignmentsToCreate.length} students.`
        });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Failed to create assignment."
        });
    }
};

// Get Assignment By ID
exports.getAssignmentById = async (req, res) => {
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    }
    try {
        const assignment = await findOwnedAssignment(req);
        if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });
        return res.status(200).json({ success: true, data: withDeadlineStatus(assignment) });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "Unable to fetch assignment." });
    }
};

// Grade Assignment
exports.gradeAssignment = async (req, res) => {
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    }
    try {
        const { grade, feedback } = req.body;
        if (typeof grade !== "number" || !Number.isFinite(grade) || grade < 0 || grade > 50) {
            return res.status(400).json({ success: false, message: "Enter a numeric grade from 0 to 50." });
        }

        const assignment = await findOwnedAssignment(req);
        if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });
        if (assignment.status === "Pending") {
            return res.status(409).json({ success: false, message: "The assignment has not been submitted yet." });
        }

        assignment.marks = grade;
        assignment.feedback = feedback || "";
        assignment.status = "Reviewed";
        await assignment.save();

        return res.status(200).json({
            success: true,
            message: "Assignment graded successfully.",
            data: {
                _id: assignment._id,
                grade: assignment.marks,
                deadlineStatus: deadlineStatus(assignment),
                status: "EVALUATED"
            }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "Unable to grade assignment." });
    }
};

// Delete Assignment
exports.deleteAssignment = async (req, res) => {
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    }
    try {
        const assignment = await findOwnedAssignment(req);
        if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });
        await assignment.deleteOne();
        return res.status(200).json({ success: true, message: "Assignment deleted successfully." });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "Unable to delete assignment." });
    }
};
