import { config } from '../config/env.js';
import { AuditLog } from '../models/AuditLog.js';
import { File } from '../models/File.js';
import { Folder } from '../models/Folder.js';
import { Group } from '../models/Group.js';
import { Permission } from '../models/Permission.js';
import { User } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { AuditLogService } from './AuditLogService.js';
import { SecurityEventService } from './SecurityEventService.js';
import { storageService } from './StorageService.js';
import { BadRequest, NotFound } from '../utils/errors.js';
import { escapeRegex } from '../utils/validation.js';

const sid = (v) => String(v);

/**
 * Application-level administration: user/group metadata, read-only views, logs and security events.
 * It manages who exists and which groups they are in. It does NOT manage external authentication
 * (that belongs to the identity provider), and it grants no access to file contents.
 */
async function audit(identity, req, entity, target, op, changes) {
  await AuditLogService.record({
    identity, req, action: 'ADMIN_CHANGE', result: 'SUCCESS',
    resource: { type: 'system', id: target?._id ?? null, name: `${entity}: ${target?.name ?? ''}`.trim() },
    metadata: { entity, op, ...(changes ? { changes } : {}) },
  });
}

export const AdminService = {
  // ---------- overview ----------
  async overview() {
    const [users, files, storage, operations, denied, events] = await Promise.all([
      User.countDocuments(),
      File.countDocuments(),
      File.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]),
      AuditLog.countDocuments(),
      AuditLog.countDocuments({ result: 'DENIED' }),
      SecurityEventService.list({ days: 7, limit: 6 }),
    ]);
    return {
      totalUsers: users,
      totalFiles: files,
      totalStorageBytes: storage[0]?.bytes ?? 0,
      accessRequests: operations, // every authorization-checked operation recorded in the audit log
      deniedRequests: denied,
      recentSecurityEvents: events,
    };
  },

  // ---------- users ----------
  async listUsers() {
    const [users, memberships] = await Promise.all([
      User.find().sort({ name: 1 }).lean(),
      UserGroup.find().populate('groupId', 'name').lean(),
    ]);
    return users.map((u) => ({
      id: sid(u._id), name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt,
      groups: memberships
        .filter((m) => sid(m.userId) === sid(u._id) && m.groupId)
        .map((m) => ({ id: sid(m.groupId._id), name: m.groupId.name })),
    }));
  },

  async createUser(identity, input, req) {
    const user = await User.create(input);
    await audit(identity, req, 'user', user, 'create', { email: user.email, role: user.role });
    return user;
  },

  async updateUser(identity, userId, changes, req) {
    const user = await User.findById(userId);
    if (!user) throw NotFound('User');
    // Lock-out guard: an admin cannot remove their own admin role or suspend themselves.
    if (sid(user._id) === identity.userId && ((changes.role && changes.role !== 'admin') || (changes.status && changes.status !== 'active'))) {
      throw BadRequest('You cannot remove your own administrator role or suspend your own account.');
    }
    Object.assign(user, changes);
    await user.save();
    await audit(identity, req, 'user', user, 'update', changes);
    return user;
  },

  async setUserGroups(identity, userId, groupIds, req) {
    const user = await User.findById(userId);
    if (!user) throw NotFound('User');
    const unique = [...new Set(groupIds)];
    const found = await Group.find({ _id: { $in: unique } }).select('name').lean();
    if (found.length !== unique.length) throw NotFound('Group');

    const current = await UserGroup.find({ userId }).lean();
    const have = new Set(current.map((m) => sid(m.groupId)));
    const want = new Set(unique);
    const toRemove = [...have].filter((g) => !want.has(g));
    const toAdd = [...want].filter((g) => !have.has(g));
    if (toRemove.length) await UserGroup.deleteMany({ userId, groupId: { $in: toRemove } });
    if (toAdd.length) await UserGroup.insertMany(toAdd.map((groupId) => ({ userId, groupId })), { ordered: false });

    await audit(identity, req, 'user', user, 'set-groups', { groups: found.map((g) => g.name) });
  },

  // ---------- groups ----------
  async listGroups() {
    const [groups, memberships] = await Promise.all([
      Group.find().sort({ name: 1 }).lean(),
      UserGroup.find().populate('userId', 'name email').lean(),
    ]);
    return groups.map((g) => {
      const members = memberships.filter((m) => sid(m.groupId) === sid(g._id) && m.userId).map((m) => ({ id: sid(m.userId._id), name: m.userId.name, email: m.userId.email }));
      return { id: sid(g._id), name: g.name, description: g.description, createdAt: g.createdAt, memberCount: members.length, members };
    });
  },

  async createGroup(identity, input, req) {
    const group = await Group.create(input);
    await audit(identity, req, 'group', group, 'create');
    return group;
  },

  async updateGroup(identity, groupId, changes, req) {
    const group = await Group.findByIdAndUpdate(groupId, { $set: changes }, { new: true, runValidators: true });
    if (!group) throw NotFound('Group');
    await audit(identity, req, 'group', group, 'update', changes);
    return group;
  },

  async deleteGroup(identity, groupId, req) {
    const group = await Group.findById(groupId);
    if (!group) throw NotFound('Group');
    await UserGroup.deleteMany({ groupId });
    await Permission.deleteMany({ subjectType: 'group', subjectId: groupId });
    await group.deleteOne();
    await audit(identity, req, 'group', group, 'delete');
  },

  // ---------- read-only inventories (metadata only, never file contents) ----------
  async listFiles({ q, page, limit }) {
    const filter = q ? { name: new RegExp(escapeRegex(q), 'i') } : {};
    const [docs, total, folders] = await Promise.all([
      File.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      File.countDocuments(filter),
      Folder.find().select('name parentId').lean(),
    ]);
    const folderMap = new Map(folders.map((f) => [sid(f._id), f]));
    const pathOf = (folderId) => {
      const parts = [];
      let cur = folderMap.get(sid(folderId));
      for (let i = 0; cur && i < 50; i++) { parts.unshift(cur.name); cur = cur.parentId ? folderMap.get(sid(cur.parentId)) : null; }
      return parts.join(' / ');
    };
    const owners = await User.find({ _id: { $in: docs.map((d) => d.ownerId) } }).select('name email').lean();
    const ownerMap = new Map(owners.map((o) => [sid(o._id), o]));
    return {
      total, page, limit,
      items: docs.map((d) => ({
        id: sid(d._id), name: d.name, extension: d.extension, size: d.size, createdAt: d.createdAt,
        location: pathOf(d.folderId), owner: ownerMap.get(sid(d.ownerId))?.name ?? '(deleted user)',
        ownerEmail: ownerMap.get(sid(d.ownerId))?.email ?? null,
      })),
    };
  },

  async listPermissions({ resourceType, page, limit }) {
    const filter = resourceType ? { resourceType } : {};
    const [grants, total] = await Promise.all([
      Permission.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Permission.countDocuments(filter),
    ]);
    const ids = (type, key) => grants.filter((g) => g[type.field] === type.value).map((g) => g[key]);
    const [files, folders, users, groups, granters] = await Promise.all([
      File.find({ _id: { $in: ids({ field: 'resourceType', value: 'file' }, 'resourceId') } }).select('name').lean(),
      Folder.find({ _id: { $in: ids({ field: 'resourceType', value: 'folder' }, 'resourceId') } }).select('name').lean(),
      User.find({ _id: { $in: ids({ field: 'subjectType', value: 'user' }, 'subjectId') } }).select('name').lean(),
      Group.find({ _id: { $in: ids({ field: 'subjectType', value: 'group' }, 'subjectId') } }).select('name').lean(),
      User.find({ _id: { $in: grants.map((g) => g.grantedBy).filter(Boolean) } }).select('name').lean(),
    ]);
    const nameMap = (docs) => new Map(docs.map((d) => [sid(d._id), d.name]));
    const maps = { file: nameMap(files), folder: nameMap(folders), user: nameMap(users), group: nameMap(groups), granter: nameMap(granters) };
    return {
      total, page, limit,
      items: grants.map((g) => ({
        id: sid(g._id),
        resourceType: g.resourceType,
        resourceName: maps[g.resourceType].get(sid(g.resourceId)) ?? '(deleted)',
        subjectType: g.subjectType,
        subjectName: maps[g.subjectType].get(sid(g.subjectId)) ?? '(deleted)',
        actions: g.actions, effect: g.effect,
        grantedBy: g.grantedBy ? maps.granter.get(sid(g.grantedBy)) ?? '(deleted user)' : null,
        createdAt: g.createdAt,
      })),
    };
  },

  // ---------- settings (read-only, never exposes secret values) ----------
  settings() {
    const c = config;
    return {
      environment: c.env,
      identity: {
        source: c.identity.cloudflareAccessEnabled ? 'cloudflare-access' : c.identity.devEnabled ? 'development' : 'none',
        cloudflareAccessEnabled: c.identity.cloudflareAccessEnabled,
        teamDomainConfigured: Boolean(c.identity.cloudflareTeamDomain),
        audienceConfigured: Boolean(c.identity.cloudflareAud),
      },
      storage: { provider: storageService.providerName, r2BucketConfigured: Boolean(c.storage.r2BucketName), maxUploadBytes: c.storage.maxUploadBytes },
      downloads: { ttlSeconds: c.downloads.ttlSeconds, mechanism: 'dev-local' },
      worker: { urlConfigured: Boolean(c.cloudflare.workerUrl) },
    };
  },
};
