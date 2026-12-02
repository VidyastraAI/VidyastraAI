const mongoose = require('mongoose');
const Course = require('./CourseManagementModel');
const Enrollment = require('../../Students/Courses/CoursesModel');
const User = require('../../Auth/userModel');
const AppError = require('../../../common/utils/AppError');

const Plan = mongoose.model('AcademicPlan', new mongoose.Schema({
  _id: String, program: String, semester: String, term: String, sections: [String], subjects: [String]
}));

function identifier(value, label) {
  const key = typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, '-') : '';
  if (!/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(key)) throw new AppError('Enter a valid ' + label + ' using letters, numbers or hyphens.', 400);
  return key;
}

function selections(values, label) {
  if (!Array.isArray(values) || !values.length || values.length > 100 || values.some(v => typeof v !== 'string' || !v.trim()))
    throw new AppError('Choose one or more ' + label + '.', 400);
  return [...new Set(values)];
}

async function syncStudent(user) {
  const studentId = String(user._id);
  // Re-read after writing. A simultaneous promotion or curriculum expansion must win over stale work.
  for (;;) {
    const current = await User.findById(studentId).select('academicClass role updatedAt').lean();
    if (!current) return;
    const key = current.role === 'student' ? current.academicClass : null;
    const subjects = key ? await Course.find({ classKey: key }).select('code name').lean() : [];
    if (subjects.length) await Enrollment.bulkWrite(subjects.map(c => ({ updateOne: {
      filter: { studentId, courseCode: c.code }, update: {
        $set: { classKey: key, courseName: c.name, status: 'Active' }, $unset: { completedAt: 1 }, $setOnInsert: { progress: 0 }
      }, upsert: true
    } })));
    await Enrollment.updateMany({ studentId, classKey: { $type: 'string', $ne: key }, status: 'Active' }, { $set: { status: 'Completed', completedAt: new Date() } });
    const saved = await User.updateOne({ _id: current._id, updatedAt: current.updatedAt }, { $unset: { placementPending: 1 } }, { timestamps: false });
    if (saved.matchedCount) return;
  }
}

async function syncPending(key) {
  for await (const user of User.find({ academicClass: key, placementPending: true }).select('_id').cursor()) await syncStudent(user);
}

async function saveCurriculum(body) {
  const program = identifier(body.program, 'program');
  const term = identifier(body.term, 'academic term');
  const semester = String(body.semester);
  if (!/^(?:[1-9]|1[0-2])$/.test(semester)) throw new AppError('Choose a semester from 1 to 12.', 400);
  const sections = selections(body.sections, 'sections').map(s => identifier(s, 'section'));
  const subjects = selections(body.subjects, 'catalog subjects');
  const base = { classKey: null };
  if (await Course.countDocuments({ ...base, code: { $in: subjects } }) !== subjects.length) throw new AppError('Choose existing catalog subjects.', 400);
  const plan = await Plan.findOneAndUpdate({ _id: [program, semester, term].join(':') }, {
    $setOnInsert: { program, semester, term }, $addToSet: { sections: { $each: sections }, subjects: { $each: subjects } }
  }, { upsert: true, returnDocument: 'after' }).lean();
  const catalog = await Course.find({ ...base, code: { $in: plan.subjects } }).lean();
  for (const section of plan.sections) {
    const classKey = [program, 'S' + semester, section, term].join(':');
    await Course.bulkWrite(catalog.map(c => ({ updateOne: {
      filter: { code: c.code + '@' + classKey, classKey }, update: { $setOnInsert: {
        classKey, catalogCode: c.code, section, academicTerm: term, department: program, semester, name: c.name
      } }, upsert: true
    } })));
    await User.updateMany({ academicClass: classKey }, { $set: { placementPending: true } });
    await syncPending(classKey);
  }
  return plan;
}

async function placeUser(user, body) {
  if (user.role !== 'teacher') user.teachingCourses = undefined;
  else if (body.teachingCourses !== undefined) {
    if (!Array.isArray(body.teachingCourses) || body.teachingCourses.some(c => typeof c !== 'string')) throw new AppError('Choose valid teaching assignments.', 400);
    const codes = [...new Set(body.teachingCourses)];
    if (await Course.countDocuments({ code: { $in: codes }, classKey: { $type: 'string' } }) !== codes.length) throw new AppError('Choose existing section courses.', 400);
    if (codes.length && await User.exists({ _id: { $ne: user._id }, teachingCourses: { $in: codes } })) throw new AppError('Another faculty account already teaches one of these sections.', 409);
    user.teachingCourses = codes;
  }
  const key = user.role === 'student' ? body.academicClass : '';
  if (key === undefined || (key || '') === (user.academicClass || '')) return;
  const sample = typeof key === 'string' && key ? await Course.findOne({ classKey: key }).lean() : null;
  if (key !== '' && !sample) throw new AppError('Choose an existing class.', 400);
  if (user.academicClass) user.academicHistory = [...new Set([...(user.academicHistory || []), user.academicClass])];
  user.academicClass = key || undefined;
  user.placementPending = true;
  if (sample) {
    user.department = sample.department;
    user.details = { ...user.details, semester: sample.semester, section: sample.section };
  } else {
    const details = { ...user.details };
    delete details.semester;
    delete details.section;
    user.details = details;
  }
}

async function promote(from, to) {
  if (typeof from !== 'string' || typeof to !== 'string') throw new AppError('Choose the current and next class.', 400);
  const [source, target] = await Promise.all([from, to].map(classKey => Course.findOne({ classKey }).lean()));
  if (!source || !target || source.department !== target.department || Number(source.semester) + 1 !== Number(target.semester) || source.academicTerm === target.academicTerm)
    throw new AppError('Choose the next semester of the same program in a new academic term.', 400);
  const result = await User.updateMany({ role: 'student', academicClass: from }, {
    $set: { academicClass: to, placementPending: true, 'details.semester': target.semester, 'details.section': target.section },
    $addToSet: { academicHistory: from }
  });
  await syncPending(to);
  return result.modifiedCount;
}

async function instructorsFor(codes) {
  const faculty = codes.length ? await User.find({ role: 'teacher', teachingCourses: { $in: codes } }).select('name teachingCourses').lean() : [];
  return new Map(faculty.flatMap(u => u.teachingCourses.map(code => [code, u])));
}

module.exports = { saveCurriculum, placeUser, promote, syncStudent, instructorsFor };
