const publicationPolicy = require('../../../common/utils/publicationPolicy');
const express = require("express");
const path = require("node:path");
const { unlink } = require("node:fs/promises");
const controller = require("./ProcessingCenterController");
const { protect, authorize } = require("../../../common/middlewares/authMiddleware");
const { upload, documentTypes } = require("../../../common/utils/uploader");
const teachingAudience = require("../../../common/utils/teachingAudience");
const LectureLibrary = require("../../Students/LectureLibrary/LectureLibraryModel");
const AppError = require("../../../common/utils/AppError");

const router = express.Router();
router.use(protect, authorize(["teacher"]));

router.get("/", controller.getAllTasks);
router.get("/:id", controller.getTaskById);
router.post("/:id/retry", controller.retryTask);
router.delete("/:id", controller.deleteTask);

async function saveUpload(req, res, label, save) {
    if (!req.file) throw new AppError("Select a file to upload.", 400);
    let data;
    try {
        const course = typeof req.body.course === "string" ? req.body.course.trim() : "";
        const title = typeof req.body[label] === "string" ? req.body[label].trim() : "";
        if (!course || !title || title.length > 200) throw new AppError("Enter a course and a title of up to 200 characters.", 400);
        const [, ...extra] = await teachingAudience(req.user, course, req.body.additionalCourses);
        data = await save({ course, extra, title, file: req.file });
    } catch (err) {
        await unlink(req.file.path).catch(cleanupError => console.error("Upload cleanup failed:", cleanupError.code));
        throw err;
    }
    res.status(201).json({ success: true, data });
}

router.post("/upload", upload.single("video"), (req, res) =>
    saveUpload(req, res, "topic", ({ course, extra, title, file }) => controller.queueVideo({
        facultyId: req.user.id, course, topic: title, filename: file.filename, additionalSections: extra.map(code => ({ course: code }))
    }))
);

router.post("/upload-document", upload.single("document"), (req, res) =>
    saveUpload(req, res, "title", async ({ course, extra, title, file }) => {
        const fields = { ...await publicationPolicy(), title, facultyId: req.user.id, facultyName: req.user.name,
            resourceType: documentTypes.get(path.extname(file.filename)), resourceUrl: `uploads/${file.filename}` };
        const lectures = [];
        try {
            for (const code of [course, ...extra]) lectures.push(await LectureLibrary.create({ ...fields, courseCode: code }));
            await controller.queueVideo({ facultyId: req.user.id, course, topic: title,
                filename: file.filename, resourceId: lectures[0]._id,
                additionalSections: lectures.slice(1).map(doc => ({ _id: doc._id, course: doc.courseCode })) });
        } catch (error) {
            if (lectures.length) await LectureLibrary.deleteMany({ _id: { $in: lectures.map(doc => doc._id) } });
            throw error;
        }
        return lectures[0];
    })
);

module.exports = router;
