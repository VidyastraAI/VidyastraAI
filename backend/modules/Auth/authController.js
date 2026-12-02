const User = require('./userModel');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { mailConfig, sendEmail } = require('../../common/utils/mail');
const { validationResult } = require('express-validator');
const Settings = require('../Admin/Settings/SettingsModel');
const AdminNotification = require('../Admin/Notifications/NotificationsModel');

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, sessionVersion: user.sessionVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: '30d', jwtid: crypto.randomUUID() }
  );
};

const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function sendVerification(user, config) {
  if (!config) return false;
  const token = crypto.randomBytes(32).toString('hex');
  const link = new URL('/verify-email', process.env.FRONTEND_URL || 'http://localhost:5173');
  link.hash = token;
  await User.updateOne({ _id: user._id, emailVerificationPending: true }, {
    emailVerificationToken: hashResetToken(token), emailVerificationExpire: new Date(Date.now() + 3600000)
  });
  try {
    await sendEmail({ email: user.email, subject: 'Verify your VidyAstra email',
      message: `Verify your email within one hour to sign in.\n\n${link}` }, config);
    return true;
  } catch (err) {
    console.error('Verification delivery failed:', err.code || err.name);
    return false;
  }
}

const verifyEmail = async (req, res) => {
  if (!validationResult(req).isEmpty()) return res.status(400).json({ message: 'Invalid verification link.' });
  const result = await User.updateOne({ emailVerificationPending: true,
    emailVerificationToken: hashResetToken(req.body.token), emailVerificationExpire: { $gt: new Date() } },
  { $unset: { emailVerificationPending: 1, emailVerificationToken: 1, emailVerificationExpire: 1 } });
  if (!result.matchedCount) return res.status(400).json({ message: 'This link has expired or has been used. Sign in to request another link.' });
  res.json({ success: true });
};

const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, email, username, password, department } = req.body;

    const userExists = await User.findOne({ $or: [{ email }, { username }] });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    const settings = await Settings.findOne({}).lean();
    const verify = Boolean(settings?.requireEmailVerification);
    const config = mailConfig(settings);
    if (verify && !config) return res.status(503).json({ message: 'Email verification needs a configured mail service. Contact your administrator.' });
    const user = await User.create({
      name,
      email,
      username,
      password,
      role: 'student',
      emailVerificationPending: verify,
      department
    });
    if (settings?.notifyOnNewUsers !== false) {
      await AdminNotification.create({ text: `New student registration: ${user.name}`, type: 'info' })
        .catch(err => console.error('Registration notification failed:', err.name));
    }
    if (verify) {
      if (!await sendVerification(user, config)) return res.status(503).json({ message: 'Account created, but verification delivery failed. Sign in to request a new email.' });
      return res.status(201).json({ success: true, verificationRequired: true, message: 'Check your email to verify your account.' });
    }

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { username, password } = req.body;

    const user = await User.findOne({ username: username.trim().toLowerCase() });
    if (!user || user.status === 'Inactive') {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }
    if (user.emailVerificationPending) {
      const sent = await sendVerification(user, mailConfig(await Settings.findOne({}).lean()));
      return res.status(sent ? 403 : 503).json({ message: sent ? 'Check your email for a new verification link before signing in.' : 'Verification email delivery is unavailable. Contact your administrator.' });
    }

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const config = mailConfig(await Settings.findOne({}).lean());
    if (!config) {
      return res.status(503).json({ success: false, message: 'Password recovery is currently unavailable.' });
    }

    const user = await User.findOne({ email: req.body.email.trim().toLowerCase(), status: { $ne: 'Inactive' } });
    if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      const digest = hashResetToken(resetToken);
      const resetUrl = new URL('/reset-password', process.env.FRONTEND_URL || 'http://localhost:5173');
      resetUrl.hash = resetToken;
      await User.updateOne({ _id: user._id }, {
        resetPasswordToken: digest,
        resetPasswordExpire: new Date(Date.now() + 10 * 60 * 1000)
      });
      try {
        await sendEmail({
          email: user.email,
          subject: 'Reset your VidyAstra password',
          message: `Use this link within 10 minutes to reset your VidyAstra password.\n\n${resetUrl}`
        }, config);
      } catch (err) {
        await User.updateOne({ _id: user._id, resetPasswordToken: digest }, {
          $unset: { resetPasswordToken: 1, resetPasswordExpire: 1 }
        });
        console.error('Password reset email delivery failed:', err.code || err.name);
      }
    }
    res.status(200).json({ success: true, message: 'If the email is registered, you will receive a password reset link.' });
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    if (!validationResult(req).isEmpty()) {
      return res.status(400).json({ success: false, message: 'Enter a valid reset token and a password of at least 6 characters.' });
    }
    const { token, password } = req.body;
    const updated = await User.updateOne({
      resetPasswordToken: hashResetToken(token),
      resetPasswordExpire: { $gt: new Date() },
      status: { $ne: 'Inactive' }
    }, {
      $set: { password: await User.hashPassword(password) },
      $unset: { resetPasswordToken: 1, resetPasswordExpire: 1 },
      $inc: { sessionVersion: 1 }
    });
    if (!updated.matchedCount) {
      return res.status(400).json({ success: false, message: 'This reset link is invalid or expired.' });
    }
    res.json({ success: true, message: 'Password updated. You can now sign in.' });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res) => {
  const { hash, expires } = req.session;
  await User.updateOne({ _id: req.user.id }, { $pull: { revokedSessions: { expires: { $lte: new Date() } } } });
  await User.updateOne({ _id: req.user.id }, { $addToSet: { revokedSessions: { hash, expires } } });
  res.json({ success: true, message: 'Logged out successfully.' });
};

module.exports = { login, register, forgotPassword, resetPassword, verifyEmail, logout };
