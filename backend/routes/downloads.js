import { Router } from 'express';
import { redeemDownload } from '../controllers/downloadController.js';
import { sensitiveLimit } from '../middleware/rateLimit.js';

const r = Router();
r.get('/:token', sensitiveLimit, redeemDownload);
export default r;
