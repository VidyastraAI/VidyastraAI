const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['student', 'teacher', 'admin'],
    default: 'student',
    lowercase: true
  },
  department: {
    type: String,
    trim: true
  },
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  status: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
  },
  academicClass: { type: String, index: true },
  academicHistory: { type: [String], default: undefined },
  placementPending: Boolean,
  teachingCourses: { type: [String], default: undefined },
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  emailVerificationPending: Boolean,
  emailVerificationToken: { type: String, select: false },
  emailVerificationExpire: { type: Date, select: false },
  revokedSessions: { type: [{ _id: false, hash: String, expires: Date }], select: false, default: undefined },
  sessionVersion: { type: Number, default: 0 }
}, {
  timestamps: true,
  toJSON: {
    transform: (doc, result) => {
      delete result.password;
      delete result.resetPasswordToken;
      delete result.resetPasswordExpire;
      delete result.emailVerificationToken;
      delete result.emailVerificationExpire;
      delete result.sessionVersion;
      delete result.revokedSessions;
      return result;
    }
  }
});

userSchema.index({ teachingCourses: 1 }, { unique: true, partialFilterExpression: { 'teachingCourses.0': { $exists: true } } });

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await this.constructor.hashPassword(this.password);
});

userSchema.statics.hashPassword = (password) => bcrypt.hash(password, 10);

// Compare user password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
