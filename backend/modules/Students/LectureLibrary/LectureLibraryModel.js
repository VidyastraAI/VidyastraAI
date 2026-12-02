const mongoose = require("mongoose");

const lectureLibrarySchema = new mongoose.Schema(
{
    title: {
        type: String,
        required: true
    },

    courseCode: {
        type: String,
        required: true
    },

    facultyName: {
        type: String,
        required: true
    },

    facultyId: String,
    jobId: String,
    collectionName: String,
    published: { type: Boolean, default: true },
    moderationStatus: { type: String, enum: ["Pending", "Approved", "Rejected"] },

    resourceType: {
        type: String,
        enum: ["PDF", "DOCX", "VIDEO", "NOTES"],
        required: true
    },

    resourceUrl: {
        type: String,
        required: true
    },

    uploadDate: {
        type: Date,
        default: Date.now
    }
});

lectureLibrarySchema.index({ courseCode: 1, resourceType: 1, published: 1 });

module.exports = mongoose.model(
    "StudentsLectureLibrary",
    lectureLibrarySchema
);
