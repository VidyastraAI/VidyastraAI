const express = require("express");
const router = express.Router();
const { getAllAssignments, createAssignment, getAssignmentById, gradeAssignment, deleteAssignment } = require("./AssignmentsController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

// Faculty Assignment Routes
router.get("/", protect, authorize(["teacher"]), getAllAssignments);
router.post("/", protect, authorize(["teacher"]), createAssignment);
router.get("/:id", protect, authorize(["teacher"]), getAssignmentById);
router.put("/:id/grade", protect, authorize(["teacher"]), gradeAssignment);
router.delete("/:id", protect, authorize(["teacher"]), deleteAssignment);

module.exports = router;