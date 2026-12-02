const publicationPolicy = require('../../../common/utils/publicationPolicy');
const LectureLibrary = require("./LectureLibraryModel");
const Enrollment = require("../Courses/CoursesModel");
const { completion } = require("../Courses/courseProgress");
const { studentLectureScope, lectureScope, requireLecture, serializeLecture } = require("../../../common/utils/lectureAccess");

const listLectures = async (req, res) => {
    const enrollments = req.user.role === "student"
        ? await Enrollment.find({ studentId: req.user.id }).select("courseCode watchedLectures completedAt").lean()
        : null;
    const scope = enrollments
        ? studentLectureScope(enrollments)
        : await lectureScope(req.user);
    const filter = req.params.courseCode ? { $and: [scope, { courseCode: req.params.courseCode }] } : scope;
    const lectures = await LectureLibrary.find(filter).sort({ uploadDate: -1 });
    const watched = new Set((enrollments || []).flatMap(course => (course.watchedLectures || []).map(String)));
    const data = lectures.map(lecture => ({ ...serializeLecture(lecture, req.user), watched: watched.has(lecture.id) }));
    res.json({ success: true, count: data.length, data });
};
exports.getAllLectures = listLectures;
exports.getLectureByCourse = listLectures;

exports.setWatched = async (req, res) => {
    const { watched } = req.body;
    if (typeof watched !== "boolean") return res.status(400).json({ message: "Choose a completion status." });
    const lecture = await requireLecture(req.user, req.params.id);
    const enrollment = await Enrollment.findOneAndUpdate(
        { studentId: req.user.id, courseCode: lecture.courseCode },
        { [watched ? "$addToSet" : "$pull"]: { watchedLectures: lecture._id } },
        { new: true }
    ).lean();
    if (!enrollment) return res.status(404).json({ message: "Course enrollment not found." });
    const ids = await LectureLibrary.distinct("_id", studentLectureScope([enrollment]));
    res.json({ success: true, watched, courseCode: lecture.courseCode, progress: completion(enrollment, ids) });
};

exports.deleteLecture = async (req, res) => {
    const lecture = await requireLecture(req.user, req.params.id);
    await lecture.deleteOne();
    res.json({ success: true, message: "Lecture deleted successfully" });
};

exports.setPublished = async (req, res) => {
    if (typeof req.body.published !== "boolean") {
        return res.status(400).json({ message: "Specify whether this lecture is published." });
    }
    const lecture = await requireLecture(req.user, req.params.id);
    if (req.body.published && lecture.moderationStatus === "Rejected") {
        return res.status(409).json({ message: "This resource was rejected by an admin and cannot be published." });
    }
    if (lecture.resourceType === "VIDEO") {
        lecture.published = req.body.published;
        if (req.body.published && lecture.moderationStatus === "Pending") {
            // Older videos can be released explicitly without bulk-publishing old drafts.
            lecture.moderationStatus = undefined;
        }
    } else if (req.body.published && lecture.moderationStatus === "Pending") {
        return res.status(409).json({ message: "This resource requires moderation approval before publication." });
    } else if (req.body.published && !lecture.published && lecture.moderationStatus !== "Approved") {
        Object.assign(lecture, await publicationPolicy());
    } else {
        lecture.published = req.body.published;
    }
    await lecture.save();
    res.json({ success: true, data: serializeLecture(lecture, req.user) });
};
