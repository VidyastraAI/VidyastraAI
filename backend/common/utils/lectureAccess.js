const jwt = require('jsonwebtoken');
const Lecture = require('../../modules/Students/LectureLibrary/LectureLibraryModel');
const User = require('../../modules/Auth/userModel');
const Enrollment = require('../../modules/Students/Courses/CoursesModel');
const findFacultyCourses = require('./facultyCourses');
const AppError = require('./AppError');

function studentLectureScope(rows) {
  const current = rows.filter(c => !c.completedAt).map(c => c.courseCode);
  const archived = rows.filter(c => c.completedAt).map(c => ({ courseCode: c.courseCode, uploadDate: { $lte: c.completedAt } }));
  const active = { courseCode: { $in: current } };
  return { published: { $ne: false }, ...(archived.length ? { $or: [active, ...archived] } : active) };
}

async function lectureScope(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'teacher') return { courseCode: { $in: (await findFacultyCourses(user)).map(c => c.code) } };
  return studentLectureScope(await Enrollment.find({ studentId: user.id }).select('courseCode completedAt').lean());
}

async function requireLecture(user, id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) {
    throw new AppError('Select a lecture to continue.', 400);
  }
  const lecture = await Lecture.findOne({ _id: id, ...await lectureScope(user) });
  if (!lecture) throw new AppError('Lecture not found.', 404);
  return lecture;
}

// Media elements cannot attach the API's bearer header. Bind the short-lived
// ticket to its issuing account, but always use current database permissions.
async function mediaLectureScope(accountId) {
  if (typeof accountId !== 'string' || !/^[a-f0-9]{24}$/i.test(accountId)) return null;
  const user = await User.findById(accountId).select('name role status placementPending teachingCourses');
  if (!user || user.status === 'Inactive' || user.placementPending ||
      !['admin', 'teacher', 'student'].includes(user.role)) return null;
  return lectureScope(user);
}

function serializeLecture(lecture, user) {
  const { collectionName, jobId, facultyId, ...data } = lecture.toObject();
  const match = /^\/?uploads\/([\w.-]+)$/.exec(data.resourceUrl);
  if (match) {
    const ticket = jwt.sign({
      filename: match[1], lectureId: lecture.id
    }, process.env.JWT_SECRET, {
      audience: 'lecture-media', subject: String(user.id), expiresIn: '2h'
    });
    data.resourceUrl = `uploads/${match[1]}?ticket=${ticket}`;
  }
  return { ...data, hasAI: Boolean(collectionName && jobId) };
}

module.exports = { studentLectureScope, lectureScope, mediaLectureScope, requireLecture, serializeLecture };
