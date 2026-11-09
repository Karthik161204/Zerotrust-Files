import { Router } from 'express';
import { myActivity } from '../controllers/activityController.js';

const r = Router();
r.get('/', myActivity);
export default r;
