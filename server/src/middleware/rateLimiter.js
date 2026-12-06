import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const isTest = env.NODE_ENV === 'test';

function createLimiter({ windowMs, max, message, skipInTest = true }) {
  return rateLimit({
    windowMs,
    max: skipInTest && isTest ? 10000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message,
        code: 'RATE_LIMIT_EXCEEDED',
        requestId: req.requestId || null
      });
    }
  });
}

export const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please try again after 15 minutes.'
});

export const apiRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 600,
  message: 'API rate limit exceeded. Please slow down.'
});

export const voteRateLimiter = createLimiter({
  windowMs: 5 * 60 * 1000,
  max: 60,
  message: 'Too many voting or submission requests. Please try again shortly.'
});

export const communityRateLimiter = createLimiter({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: 'Too many comments or reactions. Please try again later.'
});
