const User = require('../../modules/Auth/userModel');
const Course = require('../../modules/Admin/CourseManagement/CourseManagementModel');

const nameCollation = { locale: 'en', strength: 2 };

async function findFacultyCourses(user, filters = {}, projection) {
  if (!user?.name || user.role !== 'teacher') return [];
  const sameName = await User.countDocuments({ name: user.name, role: 'teacher' }).collation(nameCollation);
  const owner = { instructorId: user.id };
  const scope = sameName === 1
    ? { $or: [owner, { instructorId: null, instructor: user.name }] }
    : owner;
  const assigned = user.teachingCourses?.length ? { $or: [scope, { code: { $in: user.teachingCourses } }] } : scope;
  return Course.find({ ...filters, ...assigned }, projection).collation(nameCollation);
}

module.exports = findFacultyCourses;
