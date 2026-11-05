import { File } from '../models/File.js';
import { Folder } from '../models/Folder.js';
import { Permission } from '../models/Permission.js';
import { AuditLogService } from './AuditLogService.js';
import { ACTIONS } from '../utils/constants.js';
import { AppError, BadRequest, Forbidden, NotFound } from '../utils/errors.js';
import { evaluatePolicy } from '../utils/policy.js';

const MAX_DEPTH = 50;

const subjectFilters = (identity) => {
  const filters = [{ subjectType: 'user', subjectId: identity.userId }];
  if (identity.groups.length) {
    filters.push({ subjectType: 'group', subjectId: { $in: identity.groups.map((g) => g.id) } });
  }
  return filters;
};

/**
 * The ONE place authorization decisions are made.
 * Controllers must not re-implement permission logic.
 *
 * resource = { type: 'file' | 'folder', id }
 * chain    = [target, parent folder, grandparent, ...]
 *
 * Flow: identity -> load resource + ancestors -> load matching user/group grants -> ALLOW/DENY
 */
class AuthorizationService {
  async loadChain(resource) {
    const chain = [];
    let folderId;

    if (resource.type === 'file') {
      const file = await File.findById(resource.id).select('name ownerId folderId').lean();
      if (!file) throw NotFound('File');
      chain.push({ type: 'file', id: file._id, ownerId: file.ownerId, name: file.name });
      folderId = file.folderId;
    } else if (resource.type === 'folder') {
      folderId = resource.id;
    } else {
      throw BadRequest('Unknown resource type.');
    }

    let depth = 0;
    while (folderId) {
      if (++depth > MAX_DEPTH) throw new AppError(500, 'FOLDER_CYCLE', 'Folder hierarchy is invalid.');
      const folder = await Folder.findById(folderId).select('name ownerId parentId').lean();
      if (!folder) {
        if (chain.length === 0) throw NotFound('Folder');
        break;
      }
      chain.push({ type: 'folder', id: folder._id, ownerId: folder.ownerId, name: folder.name });
      folderId = folder.parentId;
    }
    return chain;
  }

  /** Grants that apply to this caller on any of the given nodes ({type, id}). */
  async loadGrants(nodes, identity) {
    if (!nodes.length) return [];
    const resourceFilters = nodes.map((n) => ({ resourceType: n.type, resourceId: n.id }));
    return Permission.find({ $and: [{ $or: resourceFilters }, { $or: subjectFilters(identity) }] }).lean();
  }

  async loadAllGrants(identity) {
    return Permission.find({ $or: subjectFilters(identity) }).lean();
  }

  evaluateAction(identity, chain, grants, action) {
    return evaluatePolicy({
      userId: identity.userId,
      groupIds: identity.groups.map((g) => g.id),
      chain,
      grants,
      action,
    });
  }

  /** Every action the caller may perform on chain[0]. Lets the UI show only valid buttons. */
  actionsFor(identity, chain, grants) {
    return ACTIONS.filter((a) => this.evaluateAction(identity, chain, grants, a).allowed);
  }

  async evaluate(identity, resource, action) {
    const chain = await this.loadChain(resource);
    const grants = await this.loadGrants(chain, identity);
    const decision = {
      ...this.evaluateAction(identity, chain, grants, action),
      action,
      resource: { type: chain[0].type, id: chain[0].id, name: chain[0].name },
    };
    return { decision, chain, grants };
  }

  /** Full decision, including the reason (needed for audit logs and the UI). */
  async decide(identity, resource, action) {
    return (await this.evaluate(identity, resource, action)).decision;
  }

  async canRead(identity, resource) { return (await this.decide(identity, resource, 'READ')).allowed; }
  async canWrite(identity, resource) { return (await this.decide(identity, resource, 'WRITE')).allowed; }
  async canDelete(identity, resource) { return (await this.decide(identity, resource, 'DELETE')).allowed; }
  async canShare(identity, resource) { return (await this.decide(identity, resource, 'SHARE')).allowed; }

  /**
   * Enforce a permission for a protected operation.
   * On DENY: records a DENIED audit entry and throws 403.
   * On ALLOW: returns { decision, chain, grants }. The caller records SUCCESS/FAILED afterwards.
   */
  async enforce(identity, resource, permission, { auditAction, req } = {}) {
    const evaluated = await this.evaluate(identity, resource, permission);
    if (!evaluated.decision.allowed) {
      if (auditAction) {
        await AuditLogService.record({
          identity,
          resource: evaluated.decision.resource,
          action: auditAction,
          result: 'DENIED',
          reason: evaluated.decision.reason,
          req,
        });
      }
      throw Forbidden(undefined, { reason: evaluated.decision.reason });
    }
    return evaluated;
  }

  /** Ancestors the caller may READ, root first. Hides names of folders they cannot see. */
  breadcrumbs(identity, chain, grants) {
    const crumbs = [];
    for (let i = chain.length - 1; i >= 0; i--) {
      if (this.evaluateAction(identity, chain.slice(i), grants, 'READ').allowed) {
        crumbs.push({ id: String(chain[i].id), type: chain[i].type, name: chain[i].name });
      }
    }
    return crumbs;
  }

  /**
   * Contents of a folder (parentChain = [] means top level), filtered to what the caller may READ.
   * One bulk grant query for all children instead of one per child.
   */
  async listChildren(identity, parentChain) {
    const parentId = parentChain.length ? parentChain[0].id : null;
    const [folders, files] = await Promise.all([
      Folder.find({ parentId }).sort({ name: 1 }).lean(),
      parentId ? File.find({ folderId: parentId }).sort({ name: 1 }).lean() : [],
    ]);
    const nodes = [
      ...folders.map((d) => ({ type: 'folder', id: d._id, ownerId: d.ownerId, name: d.name, doc: d })),
      ...files.map((d) => ({ type: 'file', id: d._id, ownerId: d.ownerId, name: d.name, doc: d })),
    ];
    const grants = await this.loadGrants([...nodes, ...parentChain], identity);

    const visible = [];
    for (const node of nodes) {
      const actions = this.actionsFor(identity, [node, ...parentChain], grants);
      if (actions.includes('READ')) visible.push({ type: node.type, doc: node.doc, actions });
    }
    return {
      folders: visible.filter((v) => v.type === 'folder'),
      files: visible.filter((v) => v.type === 'file'),
    };
  }

  /**
   * Files the caller may READ across the whole drive (dashboard "Recent" and "Shared with me").
   * Candidates are narrowed from grants + ownership, then each is checked with the same policy.
   * Loads the folder tree into memory: fine for this app's scale, revisit for very large drives.
   */
  async listAccessibleFiles(identity, { view = 'recent', limit = 20 } = {}) {
    const [folders, grants] = await Promise.all([
      Folder.find().select('name parentId ownerId').lean(),
      this.loadAllGrants(identity),
    ]);
    const folderMap = new Map(folders.map((f) => [String(f._id), f]));
    const childrenOf = new Map();
    for (const f of folders) {
      const key = String(f.parentId ?? 'root');
      if (!childrenOf.has(key)) childrenOf.set(key, []);
      childrenOf.get(key).push(String(f._id));
    }

    const seeds = new Set([
      ...grants.filter((g) => g.resourceType === 'folder').map((g) => String(g.resourceId)),
      ...folders.filter((f) => String(f.ownerId) === identity.userId).map((f) => String(f._id)),
    ]);
    const reach = new Set();
    const stack = [...seeds];
    while (stack.length) {
      const fid = stack.pop();
      if (reach.has(fid)) continue;
      reach.add(fid);
      stack.push(...(childrenOf.get(fid) || []));
    }
    const grantedFileIds = grants.filter((g) => g.resourceType === 'file').map((g) => g.resourceId);

    const candidates = await File.find({
      $or: [{ ownerId: identity.userId }, { folderId: { $in: [...reach] } }, { _id: { $in: grantedFileIds } }],
    })
      .sort({ updatedAt: -1 })
      .lean();

    const results = [];
    for (const file of candidates) {
      if (results.length >= limit) break;
      if (view === 'shared' && String(file.ownerId) === identity.userId) continue;

      const chain = [{ type: 'file', id: file._id, ownerId: file.ownerId, name: file.name }];
      let parent = folderMap.get(String(file.folderId));
      let depth = 0;
      while (parent && depth++ < MAX_DEPTH) {
        chain.push({ type: 'folder', id: parent._id, ownerId: parent.ownerId, name: parent.name });
        parent = parent.parentId ? folderMap.get(String(parent.parentId)) : null;
      }
      const actions = this.actionsFor(identity, chain, grants);
      if (actions.includes('READ')) results.push({ doc: file, actions });
    }
    return results;
  }
}

export const authorizationService = new AuthorizationService();
