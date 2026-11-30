const express = require('express');
const authController = require('../controllers/auth.controller');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const { authLimiter } = require('../middlewares/rateLimit');
const { registerSchema, loginSchema } = require('../validators/auth.schemas');

const router = express.Router();

// order matters: count the attempt, check the input, and only then take a database connection
router.post('/register', authLimiter, validate(registerSchema), dbSession, authController.register);
router.post('/login', authLimiter, validate(loginSchema), dbSession, authController.login);

module.exports = router;