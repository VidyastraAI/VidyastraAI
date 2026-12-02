const findFacultyCourses = require('../../../common/utils/facultyCourses');
const { withRecordedAttendance } = require('../../Students/Courses/courseProgress');
const Enrollment = require('../../Students/Courses/CoursesModel');
const Profile = require('../../Students/Profile/ProfileModel');
const Assignment = require('../../Students/Assignments/AssignmentsModel');
const Lecture = require('../../Students/LectureLibrary/LectureLibraryModel');
const ProcessingCenter = require('../ProcessingCenter/ProcessingCenterModel');

const average = values => values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length) : null;

async function getAnalytics(req, res) {
  const courses = await findFacultyCourses(req.user, {}, 'code name');
  const codes = courses.map(course => course.code);
  const scope = { $in: codes };
  const summaries = new Map(courses.map(c => [c.code, { code: c.code, name: c.name, students: 0, recordings: 0,
    attendance: null, attendanceRecords: 0, pending: 0, submitted: 0, reviewed: 0 }]));
  const byStudent = new Map();
  const byCourse = new Map();
  let completedLectures = 0;
  if (codes.length) {
    const [enrollments, assignments, videos, processed] = await Promise.all([
      Enrollment.find({ courseCode: scope }).select('courseCode studentId attendance').sort({ updatedAt: -1 }).lean().then(withRecordedAttendance),
      Assignment.aggregate([{ $match: { course: scope } }, { $group: { _id: { course: '$course', status: '$status' }, count: { $sum: 1 } } }]),
      Lecture.aggregate([{ $match: { courseCode: scope, resourceType: 'VIDEO', published: { $ne: false } } },
        { $group: { _id: '$courseCode', count: { $sum: 1 } } }]),
      ProcessingCenter.countDocuments({ facultyId: req.user.id, course: scope, transcriptStatus: 'Completed' })
    ]);
    completedLectures = processed;
    for (const { courseCode, studentId, attendance } of enrollments) {
      if (!byStudent.has(studentId)) byStudent.set(studentId, new Map());
      const student = byStudent.get(studentId);
      if (student.has(courseCode)) continue;
      student.set(courseCode, attendance);
      summaries.get(courseCode).students++;
      if (Number.isFinite(attendance)) {
        if (!byCourse.has(courseCode)) byCourse.set(courseCode, []);
        byCourse.get(courseCode).push(attendance);
      }
    }
    for (const [code, values] of byCourse) {
      summaries.get(code).attendance = average(values);
      summaries.get(code).attendanceRecords = values.length;
    }
    for (const { _id, count } of videos) summaries.get(_id).recordings = count;
    for (const { _id, count } of assignments) {
      if (['Pending', 'Submitted', 'Reviewed'].includes(_id.status)) summaries.get(_id.course)[_id.status.toLowerCase()] = count;
    }
  }
  const missing = [];
  const attendance = [];
  for (const [id, entries] of byStudent) {
    const recorded = [...entries.values()].filter(Number.isFinite);
    if (recorded.length) attendance.push(recorded.reduce((a, b) => a + b, 0) / recorded.length);
    else missing.push(id);
  }
  if (missing.length) {
    const profiles = await Profile.find({ studentId: { $in: missing } }).select('attendance').lean();
    attendance.push(...profiles.map(profile => profile.attendance).filter(Number.isFinite));
  }
  res.json({ success: true, data: { totalCourses: codes.length, totalStudents: byStudent.size, completedLectures,
    averageAttendance: average(attendance), attendanceRecords: attendance.length,
    courses: [...summaries.values()].sort((a, b) => a.code.localeCompare(b.code)) } });
}

module.exports = { getAnalytics, updateAnalytics: getAnalytics };
