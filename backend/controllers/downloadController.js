import { config } from '../config/env.js';
import { DownloadService } from '../services/DownloadService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireId } from '../utils/validation.js';

// POST /api/files/:id/download-request  -> authorization check, then a short-lived single-use request
export const requestDownload = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'file id');
  const issued = await DownloadService.issue(req.identity, id, req);
  res.status(201).json({
    downloadUrl: `/api/downloads/${issued.token}`,
    expiresAt: issued.expiresAt,
    expiresInSeconds: config.downloads.ttlSeconds,
    fileName: issued.fileName,
    mechanism: 'dev-local', // development mechanism, NOT Cloudflare-secured
  });
});

// GET /api/downloads/:token  -> validates the request, re-checks permission, streams the file
export const redeemDownload = asyncHandler(async (req, res) => {
  await DownloadService.redeem(req.identity, req.params.token, req, res);
});
