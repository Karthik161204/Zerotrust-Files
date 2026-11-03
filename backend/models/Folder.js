import mongoose from 'mongoose';
import { jsonOptions } from '../utils/schema.js';

// parentId === null means a top-level folder.
// Permissions are NOT embedded here; they live in the permissions collection.
const folderSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: jsonOptions }
);
// Nested folders: unique name per parent. Top-level folders: unique name per owner
// (otherwise two users could never both have a top-level "Documents").
folderSchema.index({ parentId: 1, name: 1 }, { unique: true, partialFilterExpression: { parentId: { $type: 'objectId' } } });
folderSchema.index({ ownerId: 1, name: 1 }, { unique: true, partialFilterExpression: { parentId: { $type: 'null' } } });
folderSchema.index({ ownerId: 1 });

export const Folder = mongoose.model('Folder', folderSchema);
