const { createHash } = require("node:crypto");
const AITutor = require("./AITutorModel");
const aiClient = require("../../../common/utils/aiClient");
const { requireLecture } = require("../../../common/utils/lectureAccess");
const AppError = require("../../../common/utils/AppError");

async function context(user, lectureId) {
    if (!lectureId) return null;
    const lecture = await requireLecture(user, String(lectureId));
    if (!lecture.collectionName) throw new AppError("This lecture has no searchable transcript.", 404);
    return lecture;
}

const current = (studentId, lectureId) =>
    AITutor.findOne({ studentId, lectureId: lectureId || null }).sort({ updatedAt: -1 });

exports.getCurrent = async (req, res) => {
    const lecture = await context(req.user, req.query.lectureId);
    const chat = await current(req.user.id, lecture?._id);
    res.json({ success: true, data: chat });
};

exports.createChat = async (req, res) => {
    const lecture = await context(req.user, req.body.lectureId);
    const chat = await AITutor.create({
        studentId: req.user.id, lectureId: lecture?._id, subject: lecture?.courseCode || req.body.subject,
        title: req.body.title
    });
    res.status(201).json({ success: true, message: "Conversation created.", data: chat });
};

async function reply(req, res) {
    const question = req.body.question ?? req.body.message;
    if (typeof question !== "string" || !question.trim() || question.length > 4000) {
        throw new AppError("Enter a question of up to 4000 characters.", 400);
    }
    const studentId = req.user.id;
    let chat;
    if (req.params.id) {
        chat = await AITutor.findOne({ _id: req.params.id, studentId });
        if (!chat) throw new AppError("Conversation not found.", 404);
        if (req.body.lectureId && (chat.lectureId || chat.messages.length) &&
            String(chat.lectureId || "") !== req.body.lectureId) {
            throw new AppError("Start a conversation for the selected lecture.", 409);
        }
    }
    const lecture = await context(req.user, chat?.lectureId || req.body.lectureId);
    if (!chat) chat = await current(studentId, lecture?._id);
    const history = (chat?.messages || []).slice(-6).map(turn => ({
        role: turn.role === "student" ? "user" : "assistant", text: turn.message.slice(0, 1200)
    }));
    const response = await aiClient.askQuestion(question.trim(), lecture?.collectionName, history);
    if (typeof response.answer !== "string" || !response.answer.trim()) {
        throw new AppError("The tutor returned an empty answer. Try again.", 502);
    }
    const messages = [
        { role: "student", message: question.trim() }, { role: "assistant", message: response.answer.trim() }
    ];
    if (chat) {
        // Commit a complete exchange only if another tab has not advanced the conversation.
        chat = await AITutor.findOneAndUpdate({
            _id: chat._id, studentId, __v: chat.__v ?? { $exists: false }
        }, {
            $push: { messages: { $each: messages } }, $inc: { __v: 1 },
            ...(lecture ? { $set: { lectureId: lecture._id, subject: lecture.courseCode } } : {})
        }, { new: true, runValidators: true });
        if (!chat) throw new AppError("This conversation changed in another tab. Reload and retry.", 409);
    } else {
        const id = createHash("sha256").update(`tutor:${studentId}:${lecture?.id || "general"}`).digest("hex").slice(0, 24);
        try {
            chat = await AITutor.create({
                _id: id, studentId, lectureId: lecture?._id, subject: lecture?.courseCode || "General",
                title: question.trim().slice(0, 100), messages
            });
        } catch (error) {
            if (error.code === 11000) throw new AppError("This conversation changed in another tab. Reload and retry.", 409);
            throw error;
        }
    }
    res.json({ success: true, answer: response.answer.trim(), collection_name: lecture?.collectionName, data: chat });
}
exports.sendMessage = reply;
exports.askAI = reply;

exports.getHistory = async (req, res) => {
    const chats = await AITutor.find({ studentId: req.user.id }).sort({ updatedAt: -1 });
    res.json({ success: true, data: chats });
};

exports.getConversation = async (req, res) => {
    const chat = await AITutor.findOne({ _id: req.params.id, studentId: req.user.id });
    if (!chat) throw new AppError("Conversation not found.", 404);
    res.json({ success: true, data: chat });
};

exports.deleteConversation = async (req, res) => {
    const chat = await AITutor.findOneAndDelete({ _id: req.params.id, studentId: req.user.id });
    if (!chat) throw new AppError("Conversation not found.", 404);
    res.json({ success: true, message: "Conversation deleted." });
};
