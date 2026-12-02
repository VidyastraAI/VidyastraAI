const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { login, register, forgotPassword, resetPassword, verifyEmail, logout } = require('./authController');

// Validation middleware
const loginValidation = [
  body('username').isString().bail().trim().notEmpty().withMessage('Username is required'),
  body('password').isString().bail().notEmpty().withMessage('Password is required')
];

const registerValidation = [
  body('name').notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('username').notEmpty().withMessage('Username is required'),
  body('password').isString().bail().isLength({ min: 6 }).isByteLength({ max: 72 })
];

const forgotPasswordValidation = [
  body('email').isEmail().withMessage('Please provide a valid email')
];

router.post('/register', registerValidation, register);
router.post('/login', loginValidation, login);
router.post('/verify-email', body('token').isString().bail().matches(/^[a-f0-9]{64}$/), verifyEmail);
router.post('/forgot-password', forgotPasswordValidation, forgotPassword);
router.put('/reset-password', [
  body('token').isString().bail().matches(/^[a-f0-9]{64}$/),
  body('password').isString().bail().isLength({ min: 6 }).isByteLength({ max: 72 })
], resetPassword);
router.post('/logout', require('../../common/middlewares/authMiddleware').protect, logout);

module.exports = router;
