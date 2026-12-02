const Conversation = require('./MessagesModel');
const StudentCourse = require('../../Students/Courses/CoursesModel');
const User = require('../../Auth/userModel');
const Course = require('../../Admin/CourseManagement/CourseManagementModel');
const AppError = require('../../../common/utils/AppError');
const findFacultyCourses = require('../../../common/utils/facultyCourses');

function participant(user) {
    return user.role === 'teacher' ? { facultyId: user.id } : { studentId: user.id };
}

function ownThread(req) {
    if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw new AppError('Invalid conversation ID.', 400);
    return { _id: req.params.id, ...participant(req.user) };
}

function textField(value, limit) {
    if (typeof value !== 'string' || !value.trim() || value.length > limit) {
        throw new AppError('Enter a subject and message within the allowed length.', 400);
    }
    return value.trim();
}

function entry(user, text) {
    return { sender: user.role === 'teacher' ? 'faculty' : 'student',
        text: textField(text, 4000), time: new Date().toISOString() };
}

exports.getAllConversations = async (req, res) => {
    res.json(await Conversation.find(participant(req.user)).sort({ updatedAt: -1 }).lean());
};

exports.getConversation = async (req, res) => {
    const conversation = await Conversation.findOne(ownThread(req));
    if (!conversation) throw new AppError('Conversation not found.', 404);
    res.json(conversation);
};

exports.createConversation = async (req, res) => {
    const courseCode = textField(req.body.courseCode, 512);
    const subject = textField(req.body.subject, 160);
    const message = entry(req.user, req.body.text);
    const studentId = req.user.role === 'student' ? req.user.id : req.body.studentId;
    if (typeof studentId !== 'string' || !/^[a-f0-9]{24}$/i.test(studentId)) throw new AppError('Select an enrolled student.', 400);
    const [student, enrolled] = await Promise.all([
        User.findOne({ _id: studentId, role: 'student', status: { $ne: 'Inactive' } }).select('name'),
        StudentCourse.exists({ courseCode, studentId, status: { $ne: 'Completed' } })
    ]);
    if (!student || !enrolled) throw new AppError('Select a course in which the student is enrolled.', 403);
    let facultyId = req.user.id;
    if (req.user.role === 'teacher') {
        const [owned] = await findFacultyCourses(req.user, { code: courseCode });
        if (!owned) throw new AppError('Select a course you teach.', 403);
    } else {
        const course = await Course.findOne({ code: courseCode }).select('classKey instructorId instructor');
        if (!course || !(course.classKey || course.instructorId || course.instructor)) throw new AppError('The course needs an assigned instructor.', 409);
        const query = course.classKey ? { teachingCourses: courseCode } : course.instructorId ? { _id: course.instructorId } : { name: course.instructor };
        const teachers = await User.find({ role: 'teacher', ...query })
            .collation({ locale: 'en', strength: 2 }).select('_id status').limit(2);
        if (teachers.length !== 1 || teachers[0].status === 'Inactive') throw new AppError('Ask the administrator to confirm the course instructor.', 409);
        facultyId = String(teachers[0]._id);
    }
    res.status(201).json(await Conversation.create({
        courseCode, studentId, facultyId, subject, studentName: student.name,
        unread: req.user.role === 'student', messages: [message]
    }));
};

// Create Announcement for all students in a course
exports.createAnnouncement = async (req, res) => {
    try {
        const { title, content, courseCode } = req.body;
        if ([title, content, courseCode].some(value => typeof value !== "string" || !value.trim())) {
            return res.status(400).json({ success: false, message: "Title, content, and courseCode are required." });
        }
        const [course] = await findFacultyCourses(req.user, { code: courseCode });
        if (!course) {
            return res.status(403).json({ success: false, message: "You can announce only to courses you teach." });
        }

        const StudentCourse = require("../../Students/Courses/CoursesModel");
        const Notification = require("../../Students/Notifications/NotificationsModel");
        const studentIds = await StudentCourse.distinct("studentId", { courseCode: course.code, status: { $ne: 'Completed' } });
        if (studentIds.length === 0) {
            return res.status(400).json({ success: false, message: "No students enrolled in this course." });
        }

        await Notification.insertMany(studentIds.map(studentId => ({
            studentId,
            title: `${course.code} · ${title.trim()}`,
            message: content.trim()
        })));

        res.status(201).json({
            success: true,
            message: `Announcement delivered to ${studentIds.length} enrolled students.`
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.replyConversation = async (req, res) => {
    const conversation = await Conversation.findOneAndUpdate(ownThread(req), {
        $push: { messages: entry(req.user, req.body.text) }, $set: { unread: req.user.role === 'student' }
    }, { new: true, runValidators: true });
    if (!conversation) throw new AppError('Conversation not found.', 404);
    res.json(conversation);
};

exports.deleteConversation = async (req, res) => {
    if (!await Conversation.findOneAndDelete(ownThread(req))) throw new AppError('Conversation not found.', 404);
    res.json({ message: 'Conversation deleted.' });
};
