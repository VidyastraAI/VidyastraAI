const { randomUUID } = require("node:crypto");
const ProcessingCenter = require("./ProcessingCenterModel");
const LectureLibrary = require("../../Students/LectureLibrary/LectureLibraryModel");
const User = require("../../Auth/userModel");
const aiClient = require("../../../common/utils/aiClient");

const { extname } = require('node:path');
const { documentTypes } = require('../../../common/utils/uploader');
const activeJobs = new Set();
const progressStates = status => ({
    transcriptStatus: status,
    summaryStatus: status,
    quizStatus: status
});

async function markFailed(task, message) {
    await ProcessingCenter.updateOne({ _id: task.id, jobId: task.jobId }, {
        ...progressStates("Failed"), error: message
    });
}

function monitorJob(task) {
    if (activeJobs.has(task.jobId)) return;
    activeJobs.add(task.jobId);
    const filter = { _id: task.id, jobId: task.jobId, transcriptStatus: "Processing" };
    let consecutiveErrors = 0;

    async function poll() {
        try {
            if (!await ProcessingCenter.exists(filter)) {
                activeJobs.delete(task.jobId);
                return;
            }
            let status;
            try {
                status = await aiClient.getJobStatus(task.jobId);
            } catch (err) {
                if (err.statusCode !== 404) throw err;
                await aiClient.processVideo(task.filename, task.jobId);
                status = { status: "pending", progress: 0 };
            }

            if (status.status === "failed") {
                await markFailed(task, status.error || "Lecture processing failed.");
                activeJobs.delete(task.jobId);
                return;
            }
            if (status.status === "completed") {
                const documentType = documentTypes.get(extname(task.filename));
                const sections = [{ _id: task.id, course: task.course }, ...(task.additionalSections || [])];
                const faculty = documentType ? null : await User.findById(task.facultyId).select("name");
                for (const section of sections) {
                    if (documentType) {
                        // Keep the original publication decision and never resurrect a deleted document.
                        await LectureLibrary.updateOne({ _id: section._id, resourceUrl: `uploads/${task.filename}` }, {
                            $set: { jobId: task.jobId, collectionName: status.collection_name }
                        });
                    } else {
                        await LectureLibrary.updateOne({ _id: section._id }, {
                            $set: {
                                title: task.topic,
                                courseCode: section.course,
                                facultyName: faculty?.name || "Faculty Instructor",
                                facultyId: task.facultyId,
                                resourceType: "VIDEO",
                                resourceUrl: `uploads/${task.filename}`,
                                jobId: task.jobId,
                                collectionName: status.collection_name
                            },
                            // Publish new recordings only once processing finishes. Keep any existing faculty decision on retry.
                            $setOnInsert: { uploadDate: new Date(), published: true }
                        }, { upsert: true, runValidators: true });
                    }
                }
                await ProcessingCenter.updateOne(filter, {
                    ...progressStates("Completed"),
                    quizStatus: status.quiz_ready === false ? "Failed" : "Completed",
                    progress: 100,
                    statusMessage: status.message || "Completed"
                });
                activeJobs.delete(task.jobId);
                return;
            }
            await ProcessingCenter.updateOne(filter, {
                progress: status.progress,
                ...(status.message ? { statusMessage: status.message } : {})
            });
            consecutiveErrors = 0;
        } catch (error) {
            console.error("Unable to update lecture processing job:", error.message);
            if (++consecutiveErrors >= 5) {
                try {
                    await markFailed(task, "Unable to process or publish this lecture. Retry when the service is available.");
                    activeJobs.delete(task.jobId);
                    return;
                } catch (err) {
                    console.error("Unable to save lecture failure:", err.message);
                }
            }
        }
        setTimeout(poll, 5_000).unref();
    }

    void poll();
}

function monitorQuizRetry(task) {
    const retryId = task.quizRetryId;
    if (activeJobs.has(retryId)) return;
    activeJobs.add(retryId);
    const filter = { _id: task.id, jobId: task.jobId, quizRetryId: retryId, quizStatus: "Processing" };
    let errors = 0;
    async function poll() {
        try {
            if (!await ProcessingCenter.exists(filter)) {
                activeJobs.delete(retryId);
                return;
            }
            const status = await aiClient.retryQuiz(task.jobId, retryId);
            if (status.status === "completed" || status.status === "failed") {
                await ProcessingCenter.updateOne(filter, {
                    $set: { quizStatus: status.status === "completed" ? "Completed" : "Failed",
                        statusMessage: status.message || status.error || "Quiz generation failed. The existing notes were kept." },
                    $unset: { quizRetryId: 1 }
                });
                activeJobs.delete(retryId);
                return;
            }
            errors = 0;
        } catch (err) {
            console.error("Unable to update quiz retry:", err.message);
            if (++errors >= 5 || err.statusCode === 404) {
                try {
                    await ProcessingCenter.updateOne(filter, {
                        $set: { quizStatus: "Failed", statusMessage: "Could not retry quiz generation. The existing notes were kept." },
                        $unset: { quizRetryId: 1 }
                    });
                    activeJobs.delete(retryId);
                    return;
                } catch (saveError) {
                    console.error("Unable to save quiz retry failure:", saveError.message);
                }
            }
        }
        setTimeout(poll, 5_000).unref();
    }
    void poll();
}

exports.resumeProcessing = async () => {
    await ProcessingCenter.updateMany(
        { transcriptStatus: "Processing", $or: [{ jobId: null }, { filename: null }] },
        { ...progressStates("Failed"), error: "This older task has no recoverable upload. Upload the video again." }
    );
    const tasks = await ProcessingCenter.find({ transcriptStatus: "Processing" });
    for (const task of tasks) monitorJob(task);
    const retries = await ProcessingCenter.find({ transcriptStatus: "Completed", quizStatus: "Processing", quizRetryId: { $type: "string" } });
    for (const task of retries) monitorQuizRetry(task);
};

exports.queueVideo = async ({ facultyId, course, topic, filename, resourceId, additionalSections }) => {
    const task = await ProcessingCenter.create({
        ...(resourceId ? { _id: resourceId } : {}),
        facultyId, course, topic, filename, additionalSections, jobId: randomUUID(), ...progressStates("Processing")
    });
    monitorJob(task);
    return task;
};

exports.getAllTasks = async (req, res) => {
    res.json(await ProcessingCenter.find({ facultyId: req.user.id }).sort({ createdAt: -1 }));
};

exports.getTaskById = async (req, res) => {
    const task = await ProcessingCenter.findOne({ _id: req.params.id, facultyId: req.user.id });
    if (!task) return res.status(404).json({ message: "Task not found." });
    res.json(task);
};

exports.retryTask = async (req, res) => {
    const quizTask = await ProcessingCenter.findOneAndUpdate({
        _id: req.params.id, facultyId: req.user.id, transcriptStatus: "Completed",
        quizStatus: "Failed", jobId: { $type: "string" }
    }, {
        $set: { quizStatus: "Processing", quizRetryId: randomUUID(), statusMessage: "Retrying quiz and flashcards. Existing notes are available." }
    }, { returnDocument: "after", runValidators: true });
    if (quizTask) {
        monitorQuizRetry(quizTask);
        return res.status(202).json(quizTask);
    }

    const task = await ProcessingCenter.findOneAndUpdate({
        _id: req.params.id,
        facultyId: req.user.id,
        transcriptStatus: "Failed",
        filename: { $type: "string" }
    }, {
        $set: { ...progressStates("Processing"), progress: 0, jobId: randomUUID() },
        $unset: { error: 1 }
    }, { new: true, runValidators: true });
    if (!task) return res.status(404).json({ message: "No retryable task was found." });
    monitorJob(task);
    res.status(202).json(task);
};

exports.deleteTask = async (req, res) => {
    const task = await ProcessingCenter.findOneAndDelete({
        _id: req.params.id, facultyId: req.user.id, transcriptStatus: { $ne: "Processing" }, quizStatus: { $ne: "Processing" }
    });
    if (!task) return res.status(404).json({ message: "No removable task was found." });
    res.json({ message: "Task deleted successfully." });
};
