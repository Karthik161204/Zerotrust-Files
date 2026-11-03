import mongoose from 'mongoose';
import { ROLES, USER_STATUSES } from '../utils/constants.js';
import { jsonOptions } from '../utils/schema.js';

// Application-level user metadata only. Credentials/authentication live elsewhere
// (Cloudflare Access in production). Email is the join key to the external identity.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, enum: ROLES, default: 'user' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
  },
  { timestamps: true, toJSON: jsonOptions }
);

export const User = mongoose.model('User', userSchema);
