const Course = require('../../Admin/CourseManagement/CourseManagementModel');
const Enrollment = require('../../Students/Courses/CoursesModel');
const { withProgress } = require('../../Students/Courses/courseProgress');
const findFacultyCourses = require('../../../common/utils/facultyCourses');

// @desc    Get courses for logged-in faculty
// @route   GET /api/faculty/courses
// @access  Private/Faculty
const getFacultyCourses = async (req, res, next) => {
  try {
    const courses = await findFacultyCourses(req.user);
    const enrollments = await withProgress(await Enrollment.find({ status: { $ne: 'Completed' }, courseCode: { $in: courses.map(c => c.code) } }).lean());
    const byCourse = new Map();
    for (const row of enrollments) {
      const total = byCourse.get(row.courseCode) || { count: 0, progress: 0 };
      total.count++;
      total.progress += row.progress;
      byCourse.set(row.courseCode, total);
    }
    res.json(courses.map(course => {
      const total = byCourse.get(course.code);
      return { ...course.toObject(), enrollments: total?.count || 0, progress: total ? Math.round(total.progress / total.count) : 0 };
    }));
  } catch (err) {
    next(err);
  }
};

const updateFacultyCourse = async (req, res, next) => {
  try {
    const courseId = req.params.id;
    const { name, schedule, semester } = req.body;
    
    let [course] = await findFacultyCourses(req.user, { _id: courseId });
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    course = await Course.findByIdAndUpdate(
      courseId,
      course.classKey ? { schedule } : { name, schedule, semester },
      { new: true, runValidators: true }
    );

    res.status(200).json({ success: true, data: course });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getFacultyCourses,
  updateFacultyCourse
};
