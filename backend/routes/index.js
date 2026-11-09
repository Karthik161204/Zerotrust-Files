import { Router } from 'express';
import { config } from '../config/env.js';
import { storageSummary } from '../controllers/fileController.js';
import { devUsers, health, me } from '../controllers/systemController.js';
import { authenticate } from '../middleware/identity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import activity from './activity.js';
import admin from './admin.js';
import downloads from './downloads.js';
import files from './files.js';
import folders from './folders.js';
import permissions from './permissions.js';

const router = Router();

// ---- Public (no identity needed) ----
router.get('/health', health);

// Development identity switcher support. Never mounted when dev identity is off.
if (config.identity.devEnabled && config.env !== 'production') {
  router.get('/dev/users', asyncHandler(devUsers));
}

// ---- Everything below requires an authenticated identity ----
// Authenticated != Authorized: each handler still runs its own authorization check.
router.use(authenticate);

router.get('/me', me);
router.get('/me/storage', storageSummary);
router.use('/folders', folders);
router.use('/files', files);
router.use('/downloads', downloads);
router.use('/permissions', permissions);
router.use('/activity', activity);
router.use('/admin', admin); // requireAdmin inside

export default router;
