import mongoose from 'mongoose';
import { jsonOptions } from '../utils/schema.js';

// Join collection: a user can belong to many groups.
const userGroupSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions }
);
userGroupSchema.index({ userId: 1, groupId: 1 }, { unique: true });
userGroupSchema.index({ groupId: 1 });

export const UserGroup = mongoose.model('UserGroup', userGroupSchema);
