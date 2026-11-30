const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');

// counts requests per client address, answers 429 through the normal error handler
function createAuthLimiter({ limit = 20, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => next(new AppError('Too many attempts, try again later', 429)),
  });
}

module.exports = { createAuthLimiter, authLimiter: createAuthLimiter() };