const AINotes = require("./AINotesModel");
const aiClient = require("../../../common/utils/aiClient");
const { requireLecture } = require("../../../common/utils/lectureAccess");
const noteFields = body => Object.fromEntries(
    ["title", "subject", "content", "aiSummary", "tags", "uploadedFile", "status"]
        .filter(key => body[key] !== undefined).map(key => [key, body[key]])
);

async function lectureMaterials(req) {
    const lecture = await requireLecture(req.user, req.body.lectureId);
    return lecture.jobId ? aiClient.getMaterials(lecture.jobId) : null;
}

// Create Note
exports.createNote = async (req, res) => {
    try {
        const note = await AINotes.create({
            studentId: req.user.id,
            ...noteFields(req.body)
        });

        res.status(201).json({
            success: true,
            message: "Note created successfully.",
            data: note
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Get All Notes
exports.getAllNotes = async (req, res) => {
    try {
        const notes = await AINotes.find({
            studentId: req.user.id
        }).sort({
            createdAt: -1
        });

        res.json({
            success: true,
            data: notes
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Get Single Note
exports.getNoteById = async (req, res) => {
    try {
        const note = await AINotes.findOne({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!note) {
            return res.status(404).json({
                success: false,
                message: "Note not found."
            });
        }

        res.json({
            success: true,
            data: note
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Update Note
exports.updateNote = async (req, res) => {
    try {
        const note = await AINotes.findOneAndUpdate(
            {
                _id: req.params.id,
                studentId: req.user.id
            },
            { $set: noteFields(req.body) },
            {
                new: true, runValidators: true
            }
        );

        if (!note) {
            return res.status(404).json({
                success: false,
                message: "Note not found."
            });
        }

        res.json({
            success: true,
            message: "Note updated successfully.",
            data: note
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Delete Note
exports.deleteNote = async (req, res) => {
    try {
        const note = await AINotes.findOneAndDelete({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!note) {
            return res.status(404).json({
                success: false,
                message: "Note not found."
            });
        }

        res.json({
            success: true,
            message: "Note deleted successfully."
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// Real AI Summary / Notes generator fetch
exports.generateSummary = async (req, res) => {
    try {
        const materials = await lectureMaterials(req);
        if (materials && materials.notes) {
            res.json({
                success: true,
                message: "AI Summary/Notes retrieved successfully.",
                data: materials.notes
            });
        } else {
            res.status(404).json({
                success: false,
                message: "No AI notes generated yet. Please process a lecture video first."
            });
        }
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            message: err.message
        });
    }
};

// Real Flashcards generator fetch
exports.generateFlashcards = async (req, res) => {
    try {
        const materials = await lectureMaterials(req);
        if (materials && materials.flashcards) {
            res.json({
                success: true,
                message: "AI Flashcards retrieved successfully.",
                data: materials.flashcards
            });
        } else {
            res.status(404).json({
                success: false,
                message: "No AI flashcards generated yet. Please process a lecture video first."
            });
        }
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            message: err.message
        });
    }
};

// Real Quiz generator fetch
exports.generateQuiz = async (req, res) => {
    try {
        const materials = await lectureMaterials(req);
        if (materials && materials.quiz) {
            res.json({
                success: true,
                message: "AI Quiz retrieved successfully.",
                data: materials.quiz
            });
        } else {
            res.status(404).json({
                success: false,
                message: "No AI quiz generated yet. Please process a lecture video first."
            });
        }
    } catch (err) {
        res.status(err.statusCode || 500).json({
            success: false,
            message: err.message
        });
    }
};
