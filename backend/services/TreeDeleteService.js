import { DownloadRequest } from '../models/DownloadRequest.js';
import { File } from '../models/File.js';
import { Folder } from '../models/Folder.js';
import { Permission } from '../models/Permission.js';
import { AuditLogService } from './AuditLogService.js';
import { authorizationService } from './AuthorizationService.js';
import { storageService } from './StorageService.js';
import { AppError, Conflict } from '../utils/errors.js';
import { planTreeDelete } from '../utils/treeDelete.js';

const MAX_ITEMS = 5000;
const tooLarge = () => new AppError(413, 'TREE_TOO_LARGE', 'This folder contains too many items to delete at once. Delete some of its contents first.');

/**
 * Recursive folder delete. All or nothing: the caller needs DELETE on the folder AND on every
 * folder and file inside it, judged by the same rules as a single delete. If any item is not
 * deletable, nothing is deleted. Each removed item gets its own audit entry.
 */
export const TreeDeleteService = {
  async collect(rootId) {
    const folders = [];
    let frontier = [rootId];
    while (frontier.length) {
      const children = await Folder.find({ parentId: { $in: frontier } }).select('name parentId ownerId').lean();
      if (folders.length + children.length > MAX_ITEMS) throw tooLarge();
      folders.push(...children.map((c) => ({ ...c, id: c._id })));
      frontier = children.map((c) => c._id);
    }
    const folderIds = [rootId, ...folders.map((f) => f._id)];
    const files = (await File.find({ folderId: { $in: folderIds } }).select('name folderId ownerId storageKey').limit(MAX_ITEMS + 1).lean())
      .map((f) => ({ ...f, id: f._id }));
    if (files.length > MAX_ITEMS) throw tooLarge();
    return { folders, files };
  },

  async run(identity, folderId, req) {
    const { chain } = await authorizationService.enforce(identity, { type: 'folder', id: folderId }, 'DELETE', { auditAction: 'DELETE', req });
    const rootResource = { type: 'folder', id: folderId, name: chain[0].name };

    const { folders, files } = await this.collect(folderId);
    const grants = await authorizationService.loadAllGrants(identity);
    const plan = planTreeDelete({
      userId: identity.userId,
      groupIds: identity.groups.map((g) => g.id),
      targetChain: chain, folders, files, grants,
    });

    if (plan.blocked > 0) {
      await AuditLogService.record({
        identity, req, resource: rootResource, action: 'DELETE', result: 'DENIED',
        reason: 'DESCENDANT_DELETE_DENIED', metadata: { blocked: plan.blocked },
      });
      // Only a count: names of items the caller may not even be able to read are not revealed.
      throw new AppError(403, 'DELETE_BLOCKED', 'Some items inside this folder cannot be deleted with your permissions, so nothing was deleted.', { blocked: plan.blocked });
    }

    // Files first, then folders. Database before storage: a leftover object is harmless.
    await File.deleteMany({ _id: { $in: plan.fileIds } });
    await DownloadRequest.updateMany({ fileId: { $in: plan.fileIds }, status: 'PENDING' }, { $set: { status: 'REVOKED' } });
    await Permission.deleteMany({ resourceType: 'file', resourceId: { $in: plan.fileIds } });

    if (await File.exists({ folderId: { $in: plan.folderIds } })) {
      await AuditLogService.record({ identity, req, resource: rootResource, action: 'DELETE', result: 'FAILED', reason: 'CHANGED_DURING_DELETE' });
      throw Conflict('The folder changed while it was being deleted. Some items were removed. Please try again.');
    }
    await Folder.deleteMany({ _id: { $in: plan.folderIds } });
    await Permission.deleteMany({ resourceType: 'folder', resourceId: { $in: plan.folderIds } });

    for (const file of files) {
      try { await storageService.deleteFile(file.storageKey); } catch (err) {
        console.error('[storage] object delete failed (orphaned):', file.storageKey, err.message);
      }
    }

    await AuditLogService.recordMany([
      ...files.map((f) => ({ identity, req, resource: { type: 'file', id: f._id, name: f.name }, action: 'DELETE', result: 'SUCCESS', metadata: { via: 'recursive-folder-delete' } })),
      ...folders.map((f) => ({ identity, req, resource: { type: 'folder', id: f._id, name: f.name }, action: 'DELETE', result: 'SUCCESS', metadata: { via: 'recursive-folder-delete' } })),
      { identity, req, resource: rootResource, action: 'DELETE', result: 'SUCCESS', metadata: { recursive: true, folders: plan.folderIds.length, files: plan.fileIds.length } },
    ]);
  },
};
