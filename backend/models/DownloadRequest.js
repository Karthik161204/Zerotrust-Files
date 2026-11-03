import mongoose from 'mongoose';
import { DOWNLOAD_STATUSES } from '../utils/constants.js';
import { jsonOptions } from '../utils/schema.js';

// A short-lived, single-use grant to fetch one file. Only a HASH of the token is stored.
//
// mechanism separates the two worlds explicitly:
//   'dev-local'          -> issued/validated by this app (development only)
//   'cloudflare-worker'  -> CLOUDFLARE WORKER INTEGRATION POINT (production, not implemented)
const downloadRequestSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    mechanism: { type: String, enum: ['dev-local', 'cloudflare-worker'], default: 'dev-local' },
    status: { type: String, enum: DOWNLOAD_STATUSES, default: 'PENDING' },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: { ...jsonOptions, transform: (d, r) => { delete r._id; delete r.tokenHash; return r; } } }
);
downloadRequestSchema.index({ fileId: 1, userId: 1 });
downloadRequestSchema.index({ expiresAt: 1 });

export const DownloadRequest = mongoose.model('DownloadRequest', downloadRequestSchema);
