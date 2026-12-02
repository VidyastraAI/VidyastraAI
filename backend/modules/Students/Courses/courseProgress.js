const Enrollment = require("./CoursesModel");
const Lecture = require("../LectureLibrary/LectureLibraryModel");

function completion(course, visibleLectures) {
    if (!Array.isArray(course.watchedLectures)) return course.progress ?? 0;
    const watched = new Set(course.watchedLectures.map(String));
    const count = visibleLectures.filter(id => watched.has(String(id))).length;
    return visibleLectures.length ? Math.round(100 * count / visibleLectures.length) : 0;
}

async function withRecordedAttendance(rows) {
    const missing = rows.filter(row => !Number.isFinite(row.attendance));
    if (!missing.length) return rows;
    const records = await require('../Progress/ProgressModel').find({
        studentId: { $in: [...new Set(missing.map(row => row.studentId))] },
        courseCode: { $in: [...new Set(missing.map(row => row.courseCode))] },
        attendancePercentage: { $gte: 0, $lte: 100 }
    }).select('studentId courseCode attendancePercentage').sort({ _id: 1 }).lean();
    const byStudent = new Map();
    for (const record of records) {
        if (!byStudent.has(record.studentId)) byStudent.set(record.studentId, new Map());
        byStudent.get(record.studentId).set(record.courseCode, record.attendancePercentage);
    }
    return rows.map(row => Number.isFinite(row.attendance) ? row : {
        ...row, attendance: byStudent.get(row.studentId)?.get(row.courseCode) ?? null
    });
}

async function withProgress(courses) {
    const codes = courses.filter(course => Array.isArray(course.watchedLectures)).map(course => course.courseCode);
    const [recorded, lectures] = await Promise.all([withRecordedAttendance(courses), codes.length ? Lecture.find({
        courseCode: { $in: codes }, published: { $ne: false }
    }).select("_id courseCode uploadDate").lean() : []]);
    const byCourse = new Map();
    for (const lecture of lectures) {
        if (!byCourse.has(lecture.courseCode)) byCourse.set(lecture.courseCode, []);
        byCourse.get(lecture.courseCode).push(lecture);
    }
    return recorded.map(course => ({
        ...course,
        progress: completion(course, (byCourse.get(course.courseCode) || []).filter(l => !course.completedAt || l.uploadDate <= course.completedAt).map(l => l._id))
    }));
}

async function studentCourses(studentId) {
    const rows = await Enrollment.find({ studentId }).lean();
    const [progress, catalog] = await Promise.all([withProgress(rows),
        require('../../Admin/CourseManagement/CourseManagementModel').find({ code: { $in: rows.map(row => row.courseCode) } })
            .select('code name instructor schedule').lean()]);
    const instructors = await require('../../Admin/CourseManagement/classes').instructorsFor(rows.filter(c => c.classKey).map(c => c.courseCode));
    const current = new Map(catalog.map(course => [course.code, course]));
    return progress.map(row => {
        const course = current.get(row.courseCode);
        return course ? { ...row, courseName: course.name, instructor: instructors.get(course.code)?.name || course.instructor || '', schedule: course.schedule || '' } : row;
    });
}
module.exports = { completion, studentCourses, withProgress, withRecordedAttendance };
