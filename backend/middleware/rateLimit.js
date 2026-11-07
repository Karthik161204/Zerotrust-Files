import { config } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { createRateLimiter } from '../utils/rateLimiter.js';

export const byIp = (req) => `ip:${req.ip}`;
export const byUser = (req) => `user:${req.identity?.userId ?? req.ip}`;

export function rateLimit({ windowSeconds, max, keyFn }) {
  const limiter = createRateLimiter({ windowMs: windowSeconds * 1000, max });
  return (req, res, next) => {
    const result = limiter.check(keyFn(req));
    if (result.allowed) return next();
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.'));
  };
}

const { windowSeconds, max, sensitiveMax } = config.rateLimit;

/** Every API request, per client address. Runs before authentication. */
export const apiLimit = rateLimit({ windowSeconds, max, keyFn: byIp });

/** Uploads and download requests/redemptions, per signed-in user. Shared budget across those routes. */
export const sensitiveLimit = rateLimit({ windowSeconds, max: sensitiveMax, keyFn: byUser });
