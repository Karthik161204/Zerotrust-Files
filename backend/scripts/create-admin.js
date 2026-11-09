// Creates (or promotes) an administrator by email. Use this to bootstrap the first admin in an
// environment where `npm run seed` is not allowed (production).
//   node scripts/create-admin.js "Full Name" person@example.com
// The email must match the email Cloudflare Access (or your identity provider) will present.
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { validateEmail, validateName } from '../utils/validation.js';

const [, , rawName, rawEmail] = process.argv;
if (!rawName || !rawEmail) {
  console.error('Usage: node scripts/create-admin.js "Full Name" person@example.com');
  process.exit(1);
}
if (!config.mongoUri) {
  console.error('MONGODB_URI is not set.');
  process.exit(1);
}

const name = validateName(rawName, 'Name');
const email = validateEmail(rawEmail);
await connectDb();
const user = await User.findOneAndUpdate(
  { email },
  { $set: { name, role: 'admin', status: 'active' } },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);
console.log(`Administrator ready: ${user.name} <${user.email}>`);
await mongoose.disconnect();
