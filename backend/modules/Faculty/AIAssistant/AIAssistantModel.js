const mongoose = require("mongoose");

const aiAssistantSchema = new mongoose.Schema(
  {
    model: {
      type: String,
      default: "auto",
      trim: true,
    },

    provider: {
      type: String,
      default: "auto",
      enum: ["auto", "gemini", "local"],
      trim: true,
    },

    systemPrompt: {
      type: String,
      default:
        "You are Vidyastra AI Faculty Assistant. Help faculty members generate lecture notes, quizzes, summaries and answer academic questions.",
    },

    temperature: {
      type: Number,
      default: 0.4, min: 0, max: 1,
    },

    maxTokens: {
      type: Number,
      default: 1200, min: 512, max: 2048,
    },

    conversationHistory: {
      type: Boolean,
      default: true,
    },

    history: {
      type: [{ _id: false, sender: String, text: String, time: Date }],
      default: [], select: false
    },
    historyEpoch: { type: String, default: "" },
    conversations: {
      type: [{ _id: false, id: String, title: String, updatedAt: Date,
        messages: [{ _id: false, sender: String, text: String, time: Date }] }],
      default: [], select: false,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("FacultyAIAssistant", aiAssistantSchema);
