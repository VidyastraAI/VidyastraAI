const express = require("express");
const router = express.Router();
const { getAllStudents, getStudentById, createStudent, updateStudent, deleteStudent } = require("./StudentsController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["teacher"]), getAllStudents);
router.get("/:id", protect, authorize(["teacher"]), getStudentById);
router.post("/", protect, authorize(["teacher"]), createStudent);
router.put("/:id", protect, authorize(["teacher"]), updateStudent);
router.delete("/:id", protect, authorize(["teacher"]), deleteStudent);

module.exports = router;