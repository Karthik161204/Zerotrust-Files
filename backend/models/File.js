import mongoose from 'mongoose';
import { jsonOptions } from '../utils/schema.js';

// Metadata only. The bytes live behind StorageProvider, addressed by storageKey.
const fileSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 255 },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    size: { type: Number, required: true, min: 0 },
    mimeType: { type: String, required: true },
    extension: { type: String, default: '' },
    storageProvider: { type: String, required: true }, // e.g. 'local-dev' | 'r2'
    storageKey: { type: String, required: true, unique: true },
  },
  { timestamps: true, toJSON: { ...jsonOptions, transform: (d, r) => { delete r._id; delete r.storageKey; return r; } } }
);
fileSchema.index({ folderId: 1, name: 1 }, { unique: true });
fileSchema.index({ ownerId: 1 });

export const File = mongoose.model('File', fileSchema);
