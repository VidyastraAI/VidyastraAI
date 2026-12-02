const mongoose = require('mongoose');
const { access, constants } = require('node:fs/promises');
const { uploadRoot } = require('../../../common/utils/uploader');
const ai = require('../../../common/utils/aiClient');
const { resources } = require('../SystemManagement/health');
const Settings = require('../Settings/SettingsModel');
const Lecture = require('../../Students/LectureLibrary/LectureLibraryModel');
const User = require('../../Auth/userModel');
const { placeUser, syncStudent } = require('../CourseManagement/classes');
const Course = require('../CourseManagement/CourseManagementModel');
const ModerationItem = require('../ContentModeration/ContentModerationModel');

// @desc    Get dashboard overview aggregates
// @route   GET /api/admin/stats
// @access  Private/Admin
const getOverviewStats = async (req, res, next) => {
  try {
    const [totalStudents, totalFaculty, totalUsers, totalCourses, pendingLegacy, pendingUploads] = await Promise.all([
      User.countDocuments({ role: 'student' }), User.countDocuments({ role: 'teacher' }), User.countDocuments({}),
      Course.countDocuments({}), ModerationItem.countDocuments({ status: 'Pending' }),
      Lecture.countDocuments({ moderationStatus: 'Pending', published: false })
    ]);
    const pendingModeration = pendingLegacy + pendingUploads;
    res.status(200).json({
      totalUsers, totalStudents,
      totalFaculty,
      totalCourses,
      pendingModeration
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get server and databases health metrics
// @route   GET /api/admin/health
// @access  Private/Admin
const getSystemHealth = async (req, res, next) => {
  try {
    const started = performance.now();
    const [usage, latency, worker, storage, settings] = await Promise.all([
      resources(), mongoose.connection.db.command({ ping: 1 }).then(() => Math.round(performance.now() - started)).catch(() => null),
      ai.request('ready', undefined, 3500).then(() => 'Operational').catch(() => 'Offline'),
      access(uploadRoot, constants.R_OK | constants.W_OK).then(() => 'Available').catch(() => 'Unavailable'),
      Settings.findOne({}).select('smtpHost smtpUser smtpPass').lean()
    ]);
    const smtpConfigured = (settings?.smtpHost || process.env.SMTP_HOST) && (settings?.smtpUser || process.env.SMTP_EMAIL)
      && (settings?.smtpPass || process.env.SMTP_PASSWORD);
    res.json({ ...usage, latencyMs: latency, dbConnection: latency === null ? 'Unavailable' : 'Healthy',
      llmEndpoint: worker, storage, smtp: smtpConfigured ? 'Configured' : 'Unconfigured' });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private/Admin
const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find({}).sort({ createdAt: -1 });
    res.status(200).json(users);
  } catch (err) {
    next(err);
  }
};

async function saveAccount(user) {
  try {
    return await user.save();
  } catch (err) {
    if (err.code === 11000) {
      const message = err.keyPattern?.teachingCourses ? 'Another instructor already teaches a selected section.' : 'This username or email is already registered.';
      throw new (require('../../../common/utils/AppError'))(message, 409);
    }
    throw err;
  }
}

// @desc    Create user
// @route   POST /api/admin/users
// @access  Private/Admin
const createUser = async (req, res, next) => {
  try {
    const { name, email, role, password, dept, roll } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim()
      || typeof role !== 'string' || typeof password !== 'string' || password.length < 6
      || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: "Enter a name, email, role, and a password of 6 to 72 bytes." });
    }
    
    // Check if user exists
    const userExists = await User.findOne({ $or: [{ email: email.toLowerCase() }, { username: name.toLowerCase().replace(/\s+/g, '') }] });
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    const username = name.toLowerCase().replace(/\s+/g, '');
    const newUser = new User({
      name,
      email,
      username,
      password,
      role: role.toLowerCase(),
      department: dept,
      details: { rollNo: roll }
    });

    await placeUser(newUser, req.body);
    await saveAccount(newUser);
    if (newUser.placementPending) await syncStudent(newUser);
    res.status(201).json(newUser);
  } catch (err) {
    next(err);
  }
};

// @desc    Update user details
// @route   PUT /api/admin/users/:id
// @access  Private/Admin
const updateUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const { name, email, role, department, status, details } = req.body;
    if (String(user._id) === req.user.id && ((role && role !== 'admin') || status === 'Inactive')) {
      return res.status(409).json({ message: 'You must retain administrator access to your current account.' });
    }
    if ((role && role.toLowerCase() !== user.role) || (status && status !== user.status)) user.sessionVersion = (user.sessionVersion || 0) + 1;
    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = email;
    if (role !== undefined) user.role = role.toLowerCase();
    if (department !== undefined) user.department = department;
    if (status !== undefined) user.status = status;
    if (details !== undefined) user.details = { ...user.details, ...details };

    await placeUser(user, req.body);
    const updatedUser = await saveAccount(user);
    if (user.placementPending) await syncStudent(user);
    res.status(200).json({ success: true, user: updatedUser });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (String(user._id) === req.user.id) return res.status(409).json({ message: 'You cannot delete the signed-in administrator.' });
    await User.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: "User deleted successfully" });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getOverviewStats,
  getSystemHealth,
  getAllUsers,
  createUser,
  updateUser,
  deleteUser
};
