import { Folder } from '../models/Folder.js';
import { File } from '../models/File.js';
import { Permission } from '../models/Permission.js';
import { AuditLogService } from '../services/AuditLogService.js';
import { authorizationService as authz } from '../services/AuthorizationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ACTIONS } from '../utils/constants.js';
import { TreeDeleteService } from '../services/TreeDeleteService.js';
import { Conflict } from '../utils/errors.js';
import { fileDto, folderDto } from '../utils/serializers.js';
import { optionalId, requireEnum, requireId, validateName } from '../utils/validation.js';

const listingDto = ({ folders, files }) => ({
  folders: folders.map((f) => folderDto(f.doc, f.actions)),
  files: files.map((f) => fileDto(f.doc, f.actions)),
});

// GET /api/folders  -> top level: only folders the caller may READ
export const listRoot = asyncHandler(async (req, res) => {
  const listing = await authz.listChildren(req.identity, []);
  res.json({ folder: null, breadcrumbs: [], ...listingDto(listing) });
});

// GET /api/folders/:id  -> folder + breadcrumbs + children the caller may READ
export const getFolder = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'folder id');
  const { chain, grants } = await authz.enforce(req.identity, { type: 'folder', id }, 'READ', { auditAction: 'VIEW', req });

  const [folder, listing] = await Promise.all([Folder.findById(id).lean(), authz.listChildren(req.identity, chain)]);
  res.json({
    folder: folderDto(folder, authz.actionsFor(req.identity, chain, grants)),
    breadcrumbs: authz.breadcrumbs(req.identity, chain, grants),
    ...listingDto(listing),
  });
});

// POST /api/folders { name, parentId|null }
export const createFolder = asyncHandler(async (req, res) => {
  const name = validateName(req.body?.name, 'Folder name');
  const parentId = optionalId(req.body?.parentId, 'parentId');

  if (parentId) {
    await authz.enforce(req.identity, { type: 'folder', id: parentId }, 'WRITE', { auditAction: 'CREATE_FOLDER', req });
  }
  // parentId === null: a top-level folder inside the caller's own space; they become its owner.

  let folder;
  try {
    folder = await Folder.create({ name, parentId, ownerId: req.identity.userId });
  } catch (err) {
    await AuditLogService.record({
      identity: req.identity, resource: { type: 'folder', id: null, name }, action: 'CREATE_FOLDER',
      result: 'FAILED', reason: err.code === 11000 ? 'NAME_CONFLICT' : 'ERROR', req,
    });
    if (err.code === 11000) throw Conflict('A folder with that name already exists here.');
    throw err;
  }
  await AuditLogService.record({
    identity: req.identity, resource: { type: 'folder', id: folder._id, name }, action: 'CREATE_FOLDER', result: 'SUCCESS', req,
  });
  res.status(201).json(folderDto(folder.toObject(), ACTIONS));
});

// PATCH /api/folders/:id { name }
export const renameFolder = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'folder id');
  const name = validateName(req.body?.name, 'Folder name');
  const { chain, grants } = await authz.enforce(req.identity, { type: 'folder', id }, 'WRITE', { auditAction: 'RENAME', req });

  const previous = chain[0].name;
  let folder;
  try {
    folder = await Folder.findByIdAndUpdate(id, { $set: { name } }, { new: true, runValidators: true }).lean();
  } catch (err) {
    await AuditLogService.record({
      identity: req.identity, resource: { type: 'folder', id, name: previous }, action: 'RENAME',
      result: 'FAILED', reason: err.code === 11000 ? 'NAME_CONFLICT' : 'ERROR', req,
    });
    if (err.code === 11000) throw Conflict('A folder with that name already exists here.');
    throw err;
  }
  await AuditLogService.record({
    identity: req.identity, resource: { type: 'folder', id, name }, action: 'RENAME', result: 'SUCCESS', req,
    metadata: { from: previous, to: name },
  });
  res.json(folderDto(folder, authz.actionsFor(req.identity, chain, grants)));
});

// DELETE /api/folders/:id  (empty folders only; ?recursive=true for the whole tree)
export const deleteFolder = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id, 'folder id');
  // ?recursive=true deletes the folder and everything inside it, all or nothing (needs DELETE on every item).
  if (req.query.recursive !== undefined && requireEnum(req.query.recursive, ['true', 'false'], 'recursive') === 'true') {
    await TreeDeleteService.run(req.identity, id, req);
    return res.status(204).end();
  }
  const { chain } = await authz.enforce(req.identity, { type: 'folder', id }, 'DELETE', { auditAction: 'DELETE', req });
  const resource = { type: 'folder', id, name: chain[0].name };

  // Recursive delete would need DELETE on every descendant, so require an empty folder.
  const [hasFolders, hasFiles] = await Promise.all([Folder.exists({ parentId: id }), File.exists({ folderId: id })]);
  if (hasFolders || hasFiles) {
    await AuditLogService.record({ identity: req.identity, resource, action: 'DELETE', result: 'FAILED', reason: 'NOT_EMPTY', req });
    throw Conflict('This folder is not empty. Move or delete its contents first.');
  }

  await Folder.deleteOne({ _id: id });
  await Permission.deleteMany({ resourceType: 'folder', resourceId: id });
  await AuditLogService.record({ identity: req.identity, resource, action: 'DELETE', result: 'SUCCESS', req });
  res.status(204).end();
});
