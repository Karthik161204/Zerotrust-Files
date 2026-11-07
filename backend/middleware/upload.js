import multer from 'multer';
import { config } from '../config/env.js';
import { authorizationService } from '../services/AuthorizationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PayloadTooLarge } from '../utils/errors.js';
import { requireId } from '../utils/validation.js';

/**
 * Upload order matters for Zero Trust:
 *   1. authorizeUpload  -> is this caller allowed to WRITE to the target folder? (before reading the body)
 *   2. uploadSingle     -> only then parse the multipart body
 * The target folder therefore travels in the query string: POST /api/files?folderId=...
 */
export const authorizeUpload = asyncHandler(async (req, _res, next) => {
  const folderId = requireId(req.query.folderId, 'folderId');
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > config.storage.maxUploadBytes + 64 * 1024) throw PayloadTooLarge();

  await authorizationService.enforce(req.identity, { type: 'folder', id: folderId }, 'WRITE', { auditAction: 'UPLOAD', req });
  req.uploadFolderId = folderId;
  next();
});

// Memory storage is bounded by MAX_UPLOAD_BYTES. For much larger files, stream to the provider instead.
export const uploadSingle = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.storage.maxUploadBytes, files: 1, fields: 0 },
}).single('file');
