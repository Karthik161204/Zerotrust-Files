import crypto from 'node:crypto';

// 256-bit random token. Only its SHA-256 hash is stored, so a database leak reveals no usable links.
export const generateToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const isWellFormedToken = (token) => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
