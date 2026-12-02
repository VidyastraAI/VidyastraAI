const mongoose = require('mongoose');
const User = require('../../Auth/userModel');
const Course = require('./CourseManagementModel');
const Enrollment = require('../../Students/Courses/CoursesModel');
const Lecture = require('../../Students/LectureLibrary/LectureLibraryModel');
const Assignment = require('../../Students/Assignments/AssignmentsModel');
const AppError = require('../../../common/utils/AppError');

const identifier = value => mongoose.isObjectIdOrHexString(value) ? { _id: value } : { code: value };

async function applyFields(course, body) {
  for (const field of ['name', 'semester', 'department', 'schedule']) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== 'string') throw new AppError('Course details must be text.', 400);
      course[field] = body[field].trim();
    }
  }
  if (body.enrollments !== undefined) {
    if (!Number.isSafeInteger(body.enrollments) || body.enrollments < 0) throw new AppError('Enter a non-negative enrollment count.', 400);
    course.enrollments = body.enrollments;
  }
  if (body.instructorId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(body.instructorId)) throw new AppError('Choose a faculty account.', 400);
    const faculty = await User.findOne({ _id: body.instructorId, role: 'teacher', status: { $ne: 'Inactive' } }).select('name');
    if (!faculty) throw new AppError('Faculty account unavailable.', 400);
    course.instructorId = faculty._id;
    course.instructor = faculty.name;
  } else if (typeof body.instructor === 'string' && body.instructor.trim() !== (course.instructor || '')) {
    const matches = await User.find({ role: 'teacher', name: body.instructor.trim(), status: { $ne: 'Inactive' } })
      .collation({ locale: 'en', strength: 2 }).select('name').limit(2);
    if (matches.length !== 1) throw new AppError('Choose a unique faculty account for this instructor.', 400);
    course.instructorId = matches[0]._id;
    course.instructor = matches[0].name;
  }
}

exports.getCourses = async (req, res) => {
  const scope = req.user.role === 'admin' ? {} : { code: { $in: req.user.role === 'student'
    ? await Enrollment.distinct('courseCode', { studentId: req.user.id })
    : (await require('../../../common/utils/facultyCourses')(req.user, {}, 'code')).map(c => c.code) } };
  const [courses, counts] = await Promise.all([Course.find(scope).sort({ code: 1 }).lean(),
    Enrollment.aggregate([{ $match: { ...(scope.code ? { courseCode: scope.code } : {}), status: { $ne: 'Completed' } } }, { $group: { _id: '$courseCode', students: { $addToSet: '$studentId' } } },
      { $project: { count: { $size: '$students' } } }])]);
  const instructors = await require('./classes').instructorsFor(courses.filter(c => c.classKey).map(c => c.code));
  const totals = new Map(counts.map(row => [row._id, row.count]));
  res.json(courses.map(course => ({ ...course, ...(instructors.has(course.code) ? { instructor: instructors.get(course.code).name, instructorId: instructors.get(course.code)._id } : {}), enrolledCount: totals.get(course.code) || 0 })));
};
exports.addCourse = async (req, res) => {
  if (typeof req.body.code !== 'string' || !req.body.code.trim() || typeof req.body.name !== 'string' || !req.body.name.trim())
    throw new AppError('Course code and name are required.', 400);
  if (req.body.code.includes('@')) throw new AppError('The @ character is reserved for section courses.', 400);
  const course = new Course({ code: req.body.code.trim().toUpperCase() });
  await applyFields(course, req.body);
  try { await course.save(); } catch (err) {
    if (err.code === 11000) throw new AppError('This course code is already in use.', 409);
    throw err;
  }
  res.status(201).json({ success: true, course });
};
exports.updateCourse = async (req, res) => {
  const course = await Course.findOne(identifier(req.params.id));
  if (!course) throw new AppError('Course not found.', 404);
  if (course.classKey) throw new AppError('Manage section faculty in User Management and subjects in Academic classes.', 409);
  await applyFields(course, req.body);
  await course.save();
  if (req.body.name !== undefined) await Course.updateMany({ catalogCode: course.code }, { $set: { name: course.name } });
  res.json({ success: true, course });
};
exports.deleteCourse = async (req, res) => {
  const course = await Course.findOne(identifier(req.params.id));
  if (!course) throw new AppError('Course not found.', 404);
  if (course.classKey || await Course.exists({ catalogCode: course.code })) throw new AppError('This course belongs to a class curriculum.', 409);
  const dependencies = await Promise.all([Enrollment.exists({ courseCode: course.code }),
    Lecture.exists({ courseCode: course.code }), Assignment.exists({ course: course.code })]);
  if (dependencies.some(Boolean) || course.lectures.length) throw new AppError('This course still has enrollments or learning materials.', 409);
  await course.deleteOne();
  res.json({ success: true, message: 'Course deleted successfully.' });
};
