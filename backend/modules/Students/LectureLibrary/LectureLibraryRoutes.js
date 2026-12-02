const express = require("express");
const router = express.Router();
const { getAllLectures, getLectureByCourse, deleteLecture, setPublished, setWatched } = require("./LectureLibraryController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");

router.get("/", protect, authorize(["student", "teacher"]), getAllLectures);
router.get("/course/:courseCode", protect, authorize(["student", "teacher"]), getLectureByCourse);
router.put("/:id/watched", protect, authorize(["student"]), setWatched);
router.delete("/:id", protect, authorize(["teacher"]), deleteLecture);
router.patch("/:id/publication", protect, authorize(["teacher"]), setPublished);

module.exports = router;
