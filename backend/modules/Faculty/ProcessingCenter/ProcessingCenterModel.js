const mongoose = require("mongoose");
const states = ["Pending", "Processing", "Completed", "Failed"];

const ProcessingCenterSchema = new mongoose.Schema(
{
    facultyId: {
        type: String,
        required: true
    },

    course: {
        type: String,
        required: true
    },

    topic: {
        type: String,
        required: true
    },

    transcriptStatus: {
        type: String,
        enum: states,
        default: "Pending"
    },

    summaryStatus: {
        type: String,
        enum: states,
        default: "Pending"
    },

    quizStatus: {
        type: String,
        enum: states,
        default: "Pending"
    },

    additionalSections: { type: [{ course: String }], default: undefined },
    filename: String,
    jobId: String,
    quizRetryId: String,
    statusMessage: String,
    error: String,

    progress: {
        type: Number,
        default: 0
    }
},
{
    timestamps: true
});

module.exports = mongoose.model("FacultyProcessingCenter", ProcessingCenterSchema);
