import mongoose from 'mongoose';
import { DownloadRequest } from '../models/DownloadRequest.js';
import { File } from '../models/File.js';
import { Permission } from '../models/Permission.js';
import { User } from '../models/User.js';
import { config } from '../config/env.js';
import { AuditLogService } from '../services/AuditLogService.js';
import { authorizationService as authz } from '../services/AuthorizationService.js';
import { PermissionService } from '../services/PermissionService.js';
import { storageService } from '../services/StorageService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ACTIONS } from '../utils/constants.js';
import { BadRequest, Conflict } from '../utils/errors.js';
import { extensionOf, inspectUpload } from '../utils/fileTypes.js';
import { fileDto, auditDto } from '../utils/serializers.js';
import { decodeUploadName, requireEnum, requireId, validateName } from '../utils/validation.js';

const VIEWS = ['recent', 'shared', 'mine'];

// GET /api/files?view=recent|shared|mine&limit=
export const listFiles = asyncHandler(async (req, res) => {
  const view = req.query.view === undefined ? 'recent' : requireEnum(req.query.view, VIEWS, 'view');
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  if (view === 'mine') {
    const docs = await File.find({ ownerId: req.identity.userId }).sort({ updatedAt: -1 }).limit(limit).lean();
    return res.json({ files: docs.map((d) => fileDto(d, ACTIONS)) });
  }
  const results = await authz.listAccessibleFiles(req.identity, { view, limit });
  res.json({ files: results.map((r) => fileDto(r.doc, r.actions)) });
});

// GET /api/me/storage
export const storageSummary = asyncHandler(async (req, res) => {
  const [row] = await File.aggregate([
    { $match: { ownerId: new mongoose.Types.ObjectId(req.identity.userId) } },
    { $group: { _id: null, usedBytes: { $sum: '$size' }, fileCount: { $sum: 1 } } },
  ]);
  res.json({ usedBytes: row?.usedBytes ?? 0, fileCount: row?.fileCount ?? 0, maxUploadBytes: config.storage.maxUploadBytes });
});

// GET /api/files/:id  -> details (needs READ)
export const getFile = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'file id');
  const { chain, grants } = await authz.enforce(req.identity, { type: 'file', id }, 'READ', { auditAction: 'VIEW', req });

  const file = await File.findById(id).lean();
  const owner = await User.findById(file.ownerId).select('name email').lean();

  const actions = authz.actionsFor(req.identity, chain, grants);
  const canShare = actions.includes('SHARE');

  // Who can access it is only shown to people allowed to manage access.
  const accessList = canShare ? await PermissionService.describe(chain) : null;
  // Recent activity: everyone sees their own; managers see everyone's.
  const activity = await AuditLogService.list({
    resourceId: id,
    actorId: canShare ? undefined : req.identity.userId,
    limit: 10,
  });

  await AuditLogService.record({
    identity: req.identity, resource: { type: 'file', id, name: file.name }, action: 'VIEW', result: 'SUCCESS', req,
  });

  res.json({
    ...fileDto(file, actions),
    owner: owner ? { id: String(owner._id), name: owner.name, email: owner.email } : null,
    breadcrumbs: authz.breadcrumbs(req.identity, chain.slice(1), grants),
    access: accessList,
    recentActivity: activity.items.map(auditDto),
  });
});

// POST /api/files?folderId=...  (multipart field "file"). Authorization already happened in authorizeUpload.
export const uploadFile = asyncHandler(async (req, res) => {
  const upload = req.file;
  if (!upload) throw BadRequest('No file was uploaded. Send a multipart form field named "file".');

  const folderId = req.uploadFolderId;
  const name = validateName(decodeUploadName(upload.originalname), 'File name', 255);
  const failure = (reason) => AuditLogService.record({
    identity: req.identity, resource: { type: 'file', id: null, name }, action: 'UPLOAD', result: 'FAILED', reason, req,
  });

  let inspected;
  try {
    inspected = inspectUpload({ filename: name, mimetype: upload.mimetype, buffer: upload.buffer });
  } catch (err) {
    await failure('INVALID_FILE');
    throw err;
  }

  if (await File.exists({ folderId, name })) {
    await failure('NAME_CONFLICT');
    throw Conflict('A file with that name already exists in this folder.');
  }

  let stored;
  try {
    stored = await storageService.uploadFile(upload.buffer, { contentType: inspected.mimeType });
  } catch (err) {
    await failure('STORAGE_ERROR');
    throw err;
  }

  let doc;
  try {
    doc = await File.create({
      name, folderId, ownerId: req.identity.userId, size: stored.size,
      mimeType: inspected.mimeType, extension: inspected.extension,
      storageProvider: stored.provider, storageKey: stored.key,
    });
  } catch (err) {
    await storageService.deleteFile(stored.key).catch((e) => console.error('[storage] cleanup failed:', e.message));
    await failure(err.code === 11000 ? 'NAME_CONFLICT' : 'ERROR');
    if (err.code === 11000) throw Conflict('A file with that name already exists in this folder.');
    throw err;
  }

  await AuditLogService.record({
    identity: req.identity, resource: { type: 'file', id: doc._id, name }, action: 'UPLOAD', result: 'SUCCESS', req,
    metadata: { size: stored.size, mimeType: inspected.mimeType },
  });
  res.status(201).json(fileDto(doc.toObject(), ACTIONS));
});

// PATCH /api/files/:id { name }  (needs WRITE; extension cannot change)
export const renameFile = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'file id');
  const name = validateName(req.body?.name, 'File name', 255);
  const { chain, grants } = await authz.enforce(req.identity, { type: 'file', id }, 'WRITE', { auditAction: 'RENAME', req });

  const existing = await File.findById(id).lean();
  const previous = existing.name;
  if (extensionOf(name) !== extensionOf(previous)) throw BadRequest('Changing the file extension is not allowed.');

  let file;
  try {
    file = await File.findByIdAndUpdate(id, { $set: { name } }, { new: true, runValidators: true }).lean();
  } catch (err) {
    await AuditLogService.record({
      identity: req.identity, resource: { type: 'file', id, name: previous }, action: 'RENAME',
      result: 'FAILED', reason: err.code === 11000 ? 'NAME_CONFLICT' : 'ERROR', req,
    });
    if (err.code === 11000) throw Conflict('A file with that name already exists in this folder.');
    throw err;
  }
  await AuditLogService.record({
    identity: req.identity, resource: { type: 'file', id, name }, action: 'RENAME', result: 'SUCCESS', req,
    metadata: { from: previous, to: name },
  });
  res.json(fileDto(file, authz.actionsFor(req.identity, chain, grants)));
});

// DELETE /api/files/:id  (needs DELETE)
export const deleteFile = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'file id');
  const { chain } = await authz.enforce(req.identity, { type: 'file', id }, 'DELETE', { auditAction: 'DELETE', req });
  const resource = { type: 'file', id, name: chain[0].name };

  const file = await File.findById(id).lean();
  await File.deleteOne({ _id: id });
  await Permission.deleteMany({ resourceType: 'file', resourceId: id });
  await DownloadRequest.updateMany({ fileId: id, status: 'PENDING' }, { $set: { status: 'REVOKED' } });

  // Database first: a leftover object is harmless, a record pointing at nothing is not.
  try {
    await storageService.deleteFile(file.storageKey);
  } catch (err) {
    console.error('[storage] object delete failed (orphaned):', file.storageKey, err.message);
  }
  await AuditLogService.record({ identity: req.identity, resource, action: 'DELETE', result: 'SUCCESS', req });
  res.status(204).end();
});
