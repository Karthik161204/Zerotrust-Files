import mongoose from 'mongoose';
import { ACTIONS, EFFECTS, RESOURCE_TYPES, SUBJECT_TYPES } from '../utils/constants.js';
import { jsonOptions } from '../utils/schema.js';

// One record = "this subject (user|group) is ALLOWED/DENIED these actions on this resource (file|folder)".
const permissionSchema = new mongoose.Schema(
  {
    resourceType: { type: String, enum: RESOURCE_TYPES, required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    subjectType: { type: String, enum: SUBJECT_TYPES, required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
    actions: {
      type: [{ type: String, enum: ACTIONS }],
      validate: { validator: (v) => v.length > 0, message: 'At least one action is required.' },
    },
    effect: { type: String, enum: EFFECTS, default: 'ALLOW' },
    grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: jsonOptions }
);
permissionSchema.index({ resourceType: 1, resourceId: 1, subjectType: 1, subjectId: 1, effect: 1 }, { unique: true });
permissionSchema.index({ subjectType: 1, subjectId: 1 });

export const Permission = mongoose.model('Permission', permissionSchema);
