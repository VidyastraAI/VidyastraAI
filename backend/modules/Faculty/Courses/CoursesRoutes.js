const express = require("express");
const router = express.Router();
const { getFacultyCourses, updateFacultyCourse } = require("./CoursesController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

// GET faculty courses
router.get("/", protect, authorize(["teacher"]), getFacultyCourses);
// PUT update faculty course
router.put("/:id", protect, authorize(["teacher"]), updateFacultyCourse);

module.exports = router;
