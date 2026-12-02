const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    siteTitle: {
      type: String,
      default: "Vidyastra AI Platform",
      trim: true,
    },

    adminEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      default: "admin@vidyastra.ai",
    },

    smtpHost: {
      type: String,
      default: "",
      trim: true,
    },

    smtpPort: {
      type: Number,
      default: 587,
    },

    smtpUser: {
      type: String,
      default: "",
      trim: true,
    },

    smtpPass: {
      type: String,
      default: "",
    },

    notifyOnNewUsers: {
      type: Boolean,
      default: true,
    },

    requireEmailVerification: {
      type: Boolean,
      default: false,
    },

    requireMaterialReview: { type: Boolean, default: false },

    moderationAlerts: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: { transform(doc, value) { value.smtpPassConfigured = Boolean(value.smtpPass); delete value.smtpPass; return value; } },
  }
);

module.exports = mongoose.model("AdminSettings", settingsSchema);
