import mongoose from 'mongoose';
import { jsonOptions } from '../utils/schema.js';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true, toJSON: jsonOptions }
);

export const Group = mongoose.model('Group', groupSchema);
