import { Router } from 'express';
import { requestDownload } from '../controllers/downloadController.js';
import { deleteFile, getFile, listFiles, renameFile, uploadFile } from '../controllers/fileController.js';
import { sensitiveLimit } from '../middleware/rateLimit.js';
import { authorizeUpload, uploadSingle } from '../middleware/upload.js';

const r = Router();
r.get('/', listFiles);
r.post('/', sensitiveLimit, authorizeUpload, uploadSingle, uploadFile); // authorize BEFORE parsing the body
r.get('/:id', getFile);
r.patch('/:id', renameFile);
r.delete('/:id', deleteFile);
r.post('/:id/download-request', sensitiveLimit, requestDownload);
export default r;
