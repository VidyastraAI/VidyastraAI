const express = require('express');
const router = express.Router();
const { getCourses, addCourse, updateCourse, deleteCourse } = require('./CourseManagementController');
const { protect, authorize } = require('../../../common/middlewares/authMiddleware');

const classes = require('./classes');

router.post('/classes', protect, authorize(['admin']), async (req, res) => res.status(201).json(await classes.saveCurriculum(req.body)));
router.post('/classes/promote', protect, authorize(['admin']), async (req, res) => res.json({ promoted: await classes.promote(req.body.from, req.body.to) }));

router.route('/courses')
  .get(protect, authorize(['admin', 'teacher', 'student']), getCourses)
  .post(protect, authorize(['admin']), addCourse);

router.route('/courses/:id')
  .put(protect, authorize(['admin']), updateCourse)
  .delete(protect, authorize(['admin']), deleteCourse);

module.exports = router;
