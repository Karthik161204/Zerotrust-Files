import { BadRequest } from './errors.js';

const OBJECT_ID = /^[a-f\d]{24}$/i;
// Control chars, path separators and characters that are unsafe on common file systems.
// eslint-disable-next-line no-control-regex
const FORBIDDEN_NAME_CHARS = /[\\/\u0000-\u001f\u007f<>:"|?*]/;

/** Requires a string that looks like an ObjectId (also blocks `?id[$ne]=x` style query objects). */
export function requireId(value, field = 'id') {
  if (typeof value !== 'string' || !OBJECT_ID.test(value)) throw BadRequest(`Invalid ${field}.`);
  return value;
}

/** null / '' / 'null' / 'root' mean "top level". */
export function optionalId(value, field = 'id') {
  if (value === undefined || value === null || value === '' || value === 'null' || value === 'root') return null;
  return requireId(value, field);
}

export function validateName(raw, label = 'Name', max = 120) {
  if (typeof raw !== 'string') throw BadRequest(`${label} is required.`);
  const name = raw.normalize('NFC').trim();
  if (!name) throw BadRequest(`${label} is required.`);
  if (name.length > max) throw BadRequest(`${label} must be at most ${max} characters.`);
  if (name === '.' || name === '..' || FORBIDDEN_NAME_CHARS.test(name)) {
    throw BadRequest(`${label} contains invalid characters.`);
  }
  return name;
}

/** Multer reports names as latin1; recover UTF-8 names when possible and drop any path part. */
export function decodeUploadName(name) {
  const raw = String(name || '');
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  const best = decoded.includes('\uFFFD') ? raw : decoded;
  return best.split(/[\\/]/).pop();
}

export function requireEnum(value, allowed, field) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw BadRequest(`${field} must be one of: ${allowed.join(', ')}.`);
  }
  return value;
}

export function parsePaging(query, { defaultLimit = 50, maxLimit = 200 } = {}) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  return { limit, page };
}

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function validateEmail(raw) {
  if (typeof raw !== 'string') throw BadRequest('Email is required.');
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw BadRequest('Enter a valid email address.');
  return email;
}

export function optionalText(raw, label, max = 300) {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') throw BadRequest(`${label} must be text.`);
  const text = raw.trim();
  if (text.length > max) throw BadRequest(`${label} must be at most ${max} characters.`);
  return text;
}

export function parseDate(value, field) {
  if (value === undefined || value === '') return undefined;
  const d = typeof value === 'string' ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw BadRequest(`${field} must be a valid date.`);
  return d;
}
