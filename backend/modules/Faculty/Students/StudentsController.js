const findFacultyCourses = require("../../../common/utils/facultyCourses");
const Enrollment = require("../../Students/Courses/CoursesModel");
const { withProgress } = require("../../Students/Courses/courseProgress");
const Profile = require("../../Students/Profile/ProfileModel");
const User = require("../../Auth/userModel");
const AppError = require("../../../common/utils/AppError");

async function roster(user, studentId) {
    const courses = await findFacultyCourses(user);
    const scope = { status: { $ne: 'Completed' }, courseCode: { $in: courses.map(c => c.code) } };
    if (studentId) scope.studentId = studentId;
    const enrollments = await withProgress(await Enrollment.find(scope).lean());
    const byStudent = new Map();
    for (const row of enrollments) {
        if (!byStudent.has(row.studentId)) byStudent.set(row.studentId, []);
        byStudent.get(row.studentId).push(row);
    }
    const ids = [...byStudent.keys()].filter(id => /^[a-f0-9]{24}$/i.test(id));
    const [students, profiles] = await Promise.all([
        User.find({ _id: { $in: ids }, role: 'student' }).select('name email username details.rollNo status').lean(),
        Profile.find({ studentId: { $in: ids } }).select('studentId attendance').lean()
    ]);
    const priorAttendance = new Map(profiles.map(p => [p.studentId, p.attendance]));
    return students.map(student => {
        const id = String(student._id);
        const rows = byStudent.get(id);
        const recorded = rows.map(row => row.attendance).filter(Number.isFinite);
        return { id, name: student.name, email: student.email, rollNo: student.details?.rollNo || student.username,
            courses: rows.map(row => ({ code: row.courseCode, progress: row.progress, attendance: row.attendance ?? null })),
            attendance: recorded.length ? Math.round(recorded.reduce((a,b) => a+b, 0) / recorded.length) : priorAttendance.get(id) ?? null,
            progress: Math.round(rows.reduce((total, row) => total + row.progress, 0) / rows.length), status: student.status };
    });
}

async function ownedCourse(req) {
    const code = req.body?.courseCode || req.query.courseCode;
    if (typeof code !== 'string' || !code.trim()) throw new AppError('Choose a course.', 400);
    const [course] = await findFacultyCourses(req.user, { code: code.trim() });
    if (!course) throw new AppError('Course not found.', 404);
    return course;
}

exports.getAllStudents = async (req, res) => res.json(await roster(req.user));
exports.getStudentById = async (req, res) => {
    const [student] = await roster(req.user, req.params.id);
    if (!student) throw new AppError('Student not found in your courses.', 404);
    res.json(student);
};
exports.createStudent = async (req, res) => {
    const course = await ownedCourse(req);
    if (course.classKey) throw new AppError('Required rosters are managed by class placement.', 409);
    const id = req.body.studentId;
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) throw new AppError('Choose a student account.', 400);
    if (!await User.exists({ _id: id, role: 'student', status: { $ne: 'Inactive' } })) throw new AppError('Student account not found.', 404);
    const enrollment = await Enrollment.findOneAndUpdate({ studentId: id, courseCode: course.code },
        { $setOnInsert: { courseName: course.name, instructor: course.instructor || '' } },
        { upsert: true, returnDocument: 'after', runValidators: true });
    res.status(201).json(enrollment);
};
exports.updateStudent = async (req, res) => {
    const course = await ownedCourse(req);
    const attendance = req.body.attendance;
    if (!Number.isFinite(attendance) || attendance < 0 || attendance > 100) throw new AppError('Enter attendance from 0 to 100.', 400);
    const enrollment = await Enrollment.findOneAndUpdate({ studentId: req.params.id, courseCode: course.code, status: { $ne: 'Completed' } },
        { $set: { attendance } }, { returnDocument: 'after', runValidators: true });
    if (!enrollment) throw new AppError('Student is not enrolled in this course.', 404);
    res.json(enrollment);
};
exports.deleteStudent = async (req, res) => {
    const course = await ownedCourse(req);
    if (course.classKey) throw new AppError('Required rosters are managed by class placement.', 409);
    const result = await Enrollment.deleteOne({ studentId: req.params.id, courseCode: course.code });
    if (!result.deletedCount) throw new AppError('Enrollment not found.', 404);
    res.json({ success: true, message: 'Student withdrawn from the selected course.' });
};
