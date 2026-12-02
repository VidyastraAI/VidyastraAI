const Assignment = require("./AssignmentsModel");
const { withDeadlineStatus } = require('./deadlineStatus');
const aiClient = require("../../../common/utils/aiClient");

// Create Assignment (placeholder for Faculty integration)
exports.createAssignment = async (req, res) => {
    try {

        const { course, title, description, dueDate } = req.body;
        const assignment = await Assignment.create({ studentId: req.user.id, course, title, description, dueDate });

        res.status(201).json({
            success: true,
            message: "Assignment created successfully.",
            data: withDeadlineStatus(assignment)
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }
};

// Get All Assignments
exports.getAssignments = async (req, res) => {

    try {

        const assignments = await Assignment.find({
            studentId: req.user.id
        }).sort({ dueDate: 1 });

        res.json({
            success: true,
            data: assignments.map(withDeadlineStatus)
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

// Get Single Assignment
exports.getAssignment = async (req, res) => {

    try {

        const assignment = await Assignment.findOne({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!assignment) {
            return res.status(404).json({
                success: false,
                message: "Assignment not found."
            });
        }

        res.json({
            success: true,
            data: withDeadlineStatus(assignment)
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

// Submit Assignment
exports.submitAssignment = async (req, res) => {

    try {

        const text = req.body.submissionText;
        const file = req.body.submittedFile || "";
        if ((text !== undefined && typeof text !== "string") || typeof file !== "string"
            || (!text?.trim() && !file.trim()) || (text?.length || 0) > 50000 || file.length > 2048) {
            return res.status(400).json({ message: "Provide a solution (up to 50,000 characters) or a submission file." });
        }
        const filter = { _id: req.params.id, studentId: req.user.id };
        const changes = { submissionText: text?.trim() || "", submittedFile: file.trim(), status: "Submitted", submittedAt: new Date() };
        let assignment = await Assignment.findOneAndUpdate(
            { ...filter, status: "Pending" }, { $set: changes }, { new: true, runValidators: true }
        );
        if (!assignment) {
            assignment = await Assignment.findOne(filter);
            if (!assignment) return res.status(404).json({ message: "Assignment not found." });
            if (assignment.submissionText !== changes.submissionText || assignment.submittedFile !== changes.submittedFile) {
                return res.status(409).json({ message: "This assignment has already been submitted." });
            }
        }

        res.json({
            success: true,
            message: "Assignment submitted successfully.",
            data: withDeadlineStatus(assignment)
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

// Delete Assignment
exports.deleteAssignment = async (req, res) => {

    try {

        const assignment = await Assignment.findOneAndDelete({
            _id: req.params.id,
            studentId: req.user.id
        });

        if (!assignment) {

            return res.status(404).json({
                success: false,
                message: "Assignment not found."
            });

        }

        res.json({
            success: true,
            message: "Assignment deleted successfully."
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

exports.generateFeedback = async (req, res) => {
    const assignment = await Assignment.findOne({ _id: req.body.assignmentId, studentId: req.user.id });
    if (!assignment) return res.status(404).json({ message: "Assignment not found." });
    if (!assignment.submissionText?.trim()) return res.status(409).json({ message: "Submit a written solution to get feedback." });
    const prompt = `Give concise formative feedback on this student's submitted answer. Identify strengths and a concrete improvement. Do not assign a grade.\nAssignment: ${assignment.title}\nInstructions: ${assignment.description.slice(0, 600)}\nStudent answer: ${assignment.submissionText.slice(0, 2500)}`;
    const { answer } = await aiClient.askQuestion(prompt);
    if (!answer?.trim()) return res.status(502).json({ message: "The tutor returned no feedback. Try again." });
    res.json({ success: true, data: answer });
};
