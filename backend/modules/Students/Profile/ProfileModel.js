const mongoose = require("mongoose");

const profileSchema = new mongoose.Schema({
    studentId: {
        type: String,
        required: true,
        unique: true
    },

    name: {
        type: String,
        required: true
    },

    email: {
        type: String,
        required: true
    },

    department: {
        type: String,
        default: ""
    },

    semester: {
        type: Number,
        default: null
    },

    cgpa: {
        type: Number,
        default: 0
    },

    attendance: {
        type: Number,
        default: null
    },

    phone: {
        type: String,
        default: ""
    },

    studyGoal: {
        type: String,
        default: ""
    },

    studyTime: {
        type: String,
        default: ""
    },

    emailAlerts: {
        type: Boolean,
        default: false
    },

    smsAlerts: {
        type: Boolean,
        default: false
    }
});

module.exports = mongoose.model(
    "StudentsProfile",
    profileSchema
);
