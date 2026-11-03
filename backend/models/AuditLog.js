import mongoose from 'mongoose';
import { AUDIT_ACTIONS, AUDIT_RESULTS, RESOURCE_TYPES } from '../utils/constants.js';
import { jsonOptions } from '../utils/schema.js';

// resourceName/actorEmail are deliberately denormalized: the audit trail must stay
// readable after a file is deleted or a user is renamed.
const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: null },
    resourceType: { type: String, enum: [...RESOURCE_TYPES, 'system'], required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    resourceName: { type: String, default: '' },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    result: { type: String, enum: AUDIT_RESULTS, required: true },
    reason: { type: String, default: '' }, // e.g. NO_MATCHING_GRANT, EXPLICIT_DENY, DOWNLOAD_EXPIRED
    ip: { type: String, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions }
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ resourceId: 1, createdAt: -1 });
auditLogSchema.index({ result: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
