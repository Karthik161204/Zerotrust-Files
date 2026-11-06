import { pipeline } from 'node:stream/promises';
import { config } from '../config/env.js';
import { DownloadRequest } from '../models/DownloadRequest.js';
import { File } from '../models/File.js';
import { AuditLogService } from './AuditLogService.js';
import { authorizationService } from './AuthorizationService.js';
import { storageService } from './StorageService.js';
import { AppError, Forbidden, NotFound } from '../utils/errors.js';
import { generateToken, hashToken, isWellFormedToken } from '../utils/downloadToken.js';
import { attachmentHeader } from '../utils/http.js';

const MESSAGES = {
  DOWNLOAD_EXPIRED: 'This download request is no longer valid. Please request a new download.',
  DOWNLOAD_ALREADY_USED: 'This download request has already been used. Please request a new download.',
  DOWNLOAD_REVOKED: 'This download request is no longer valid. Please request a new download.',
};

/**
 * ============================================================
 *  DEVELOPMENT DOWNLOAD MECHANISM  (mechanism = 'dev-local')
 * ============================================================
 * This app issues and validates its own short-lived, single-use download requests.
 * It is NOT Cloudflare-secured and must not be described as such.
 *
 * ============================================================
 *  CLOUDFLARE WORKER INTEGRATION POINT
 * ============================================================
 * In production, issue() and redeem() are the seam where the Worker takes over: the app
 * authorizes, then asks the Worker for a signed, expiring R2 URL (CLOUDFLARE_WORKER_URL),
 * and the Worker validates it and streams the object. Controllers, authorization and the
 * frontend contract (POST download-request -> { downloadUrl, expiresAt }) stay the same.
 */
export const DownloadService = {
  /** Step 1: authorize, then mint a short-lived single-use request. */
  async issue(identity, fileId, req) {
    await authorizationService.enforce(identity, { type: 'file', id: fileId }, 'READ', { auditAction: 'DOWNLOAD', req });

    const file = await File.findById(fileId).select('name').lean();
    if (!file) throw NotFound('File');

    const token = generateToken();
    const expiresAt = new Date(Date.now() + config.downloads.ttlSeconds * 1000);
    await DownloadRequest.create({
      fileId,
      userId: identity.userId,
      tokenHash: hashToken(token),
      mechanism: 'dev-local',
      expiresAt,
    });
    return { token, expiresAt, fileName: file.name };
  },

  /** Step 2: validate the request, re-check permission, then stream the file. */
  async redeem(identity, token, req, res) {
    if (!isWellFormedToken(token)) {
      await AuditLogService.record({ identity, action: 'DOWNLOAD', result: 'DENIED', reason: 'INVALID_DOWNLOAD_TOKEN', req });
      throw NotFound('Download request');
    }

    const request = await DownloadRequest.findOne({ tokenHash: hashToken(token) });
    if (!request) {
      await AuditLogService.record({ identity, action: 'DOWNLOAD', result: 'DENIED', reason: 'INVALID_DOWNLOAD_TOKEN', req });
      throw NotFound('Download request');
    }

    const file = await File.findById(request.fileId);
    const resource = { type: 'file', id: request.fileId, name: file?.name ?? '' };

    // A request is bound to the user it was issued to.
    if (String(request.userId) !== identity.userId) {
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'DENIED', reason: 'DOWNLOAD_USER_MISMATCH', req });
      throw Forbidden();
    }
    if (!file) {
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'FAILED', reason: 'FILE_MISSING', req });
      throw NotFound('File');
    }

    // Expired / used / revoked.
    const expired = request.expiresAt <= new Date();
    if (request.status !== 'PENDING' || expired) {
      const reason =
        request.status === 'USED' ? 'DOWNLOAD_ALREADY_USED'
        : request.status === 'REVOKED' ? 'DOWNLOAD_REVOKED'
        : 'DOWNLOAD_EXPIRED';
      if (request.status === 'PENDING') await DownloadRequest.updateOne({ _id: request._id, status: 'PENDING' }, { $set: { status: 'EXPIRED' } });
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'DENIED', reason, req });
      throw new AppError(403, reason, MESSAGES[reason]);
    }

    // Zero Trust: permission is checked again at redemption, not only when the request was issued.
    await authorizationService.enforce(identity, { type: 'file', id: file._id }, 'READ', { auditAction: 'DOWNLOAD', req });

    // Single use, atomically: only one concurrent redeemer can win.
    const claimed = await DownloadRequest.findOneAndUpdate(
      { _id: request._id, status: 'PENDING', expiresAt: { $gt: new Date() } },
      { $set: { status: 'USED', usedAt: new Date() } }
    );
    if (!claimed) {
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'DENIED', reason: 'DOWNLOAD_ALREADY_USED', req });
      throw new AppError(403, 'DOWNLOAD_ALREADY_USED', MESSAGES.DOWNLOAD_ALREADY_USED);
    }

    let object;
    try {
      object = await storageService.downloadFile(file.storageKey);
    } catch (err) {
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'FAILED', reason: 'STORAGE_ERROR', req });
      throw err;
    }

    res.status(200);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(object.size));
    res.setHeader('Content-Disposition', attachmentHeader(file.name));
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      await pipeline(object.stream, res);
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'SUCCESS', req });
    } catch (err) {
      await AuditLogService.record({ identity, resource, action: 'DOWNLOAD', result: 'FAILED', reason: 'STREAM_ERROR', req });
      if (!res.headersSent) throw err;
      res.destroy(err);
    }
  },
};
