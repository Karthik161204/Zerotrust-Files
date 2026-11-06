import { Group } from '../models/Group.js';
import { Permission } from '../models/Permission.js';
import { User } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { AuditLogService } from './AuditLogService.js';
import { authorizationService } from './AuthorizationService.js';
import { ACTIONS } from '../utils/constants.js';
import { BadRequest, Forbidden, NotFound } from '../utils/errors.js';

const sid = (v) => String(v);

export const PermissionService = {
  /** Every grant on the resource and its ancestors, with readable subject names. */
  async describe(chain) {
    const grants = await Permission.find({ $or: chain.map((n) => ({ resourceType: n.type, resourceId: n.id })) }).lean();
    const userIds = grants.filter((g) => g.subjectType === 'user').map((g) => g.subjectId);
    const groupIds = grants.filter((g) => g.subjectType === 'group').map((g) => g.subjectId);
    const [users, groups] = await Promise.all([
      User.find({ _id: { $in: userIds } }).select('name email').lean(),
      Group.find({ _id: { $in: groupIds } }).select('name').lean(),
    ]);
    const userMap = new Map(users.map((u) => [sid(u._id), u]));
    const groupMap = new Map(groups.map((g) => [sid(g._id), g]));

    return grants
      .map((g) => {
        const level = chain.findIndex((n) => n.type === g.resourceType && sid(n.id) === sid(g.resourceId));
        const subject = g.subjectType === 'user' ? userMap.get(sid(g.subjectId)) : groupMap.get(sid(g.subjectId));
        return {
          id: sid(g._id),
          resourceType: g.resourceType,
          resourceId: sid(g.resourceId),
          resourceName: chain[level]?.name ?? '',
          inherited: level > 0,
          subjectType: g.subjectType,
          subjectId: sid(g.subjectId),
          subjectName: subject?.name ?? '(deleted)',
          subjectEmail: subject?.email ?? null,
          actions: g.actions,
          effect: g.effect,
        };
      })
      .sort((a, b) => Number(a.inherited) - Number(b.inherited) || a.subjectName.localeCompare(b.subjectName));
  },

  /** Users and groups the sharer can pick from. Only returned to callers who hold SHARE. */
  async directory() {
    const [users, groups] = await Promise.all([
      User.find({ status: 'active' }).sort({ name: 1 }).select('name email').lean(),
      Group.find().sort({ name: 1 }).select('name description').lean(),
    ]);
    return {
      users: users.map((u) => ({ id: sid(u._id), name: u.name, email: u.email })),
      groups: groups.map((g) => ({ id: sid(g._id), name: g.name, description: g.description })),
    };
  },

  /**
   * Set what one subject may (or may not) do on one resource.
   * Rules: caller needs SHARE; cannot grant actions they do not hold themselves;
   * cannot DENY the resource owner. Setting an effect removes the overlapping actions
   * from the opposite effect for the same subject, so a subject never has contradictory entries.
   */
  async upsert(identity, input, req) {
    const { resourceType, resourceId, subjectType, subjectId, actions, effect } = input;
    const resource = { type: resourceType, id: resourceId };
    const { chain } = await authorizationService.enforce(identity, resource, 'SHARE', { auditAction: 'SHARE', req });
    const auditResource = { type: chain[0].type, id: chain[0].id, name: chain[0].name };

    const subject = subjectType === 'user'
      ? await User.findById(subjectId).select('name email').lean()
      : await Group.findById(subjectId).select('name').lean();
    if (!subject) throw NotFound('User or group');

    if (effect === 'ALLOW') {
      for (const action of actions) {
        const held = await authorizationService.decide(identity, resource, action);
        if (!held.allowed) {
          await AuditLogService.record({ identity, resource: auditResource, action: 'SHARE', result: 'DENIED', reason: 'CANNOT_GRANT_UNHELD_ACTION', req });
          throw Forbidden('You can only grant permissions that you hold yourself.');
        }
      }
    } else {
      const ownerId = sid(chain[0].ownerId);
      const hitsOwner = subjectType === 'user'
        ? sid(subjectId) === ownerId
        : Boolean(await UserGroup.exists({ groupId: subjectId, userId: ownerId }));
      if (hitsOwner) throw BadRequest('You cannot deny access to the resource owner.');
    }

    const key = { resourceType, resourceId, subjectType, subjectId };
    const permission = await Permission.findOneAndUpdate(
      { ...key, effect },
      { $set: { actions, grantedBy: identity.userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const opposite = await Permission.findOne({ ...key, effect: effect === 'ALLOW' ? 'DENY' : 'ALLOW' });
    if (opposite) {
      const remaining = opposite.actions.filter((a) => !actions.includes(a));
      if (remaining.length === 0) await opposite.deleteOne();
      else { opposite.actions = remaining; await opposite.save(); }
    }

    await AuditLogService.record({
      identity, resource: auditResource, action: 'SHARE', result: 'SUCCESS', req,
      metadata: { change: 'GRANT', effect, actions, subjectType, subjectName: subject.name },
    });
    return permission;
  },

  async revoke(identity, permissionId, req) {
    const permission = await Permission.findById(permissionId);
    if (!permission) throw NotFound('Permission');
    const resource = { type: permission.resourceType, id: permission.resourceId };
    const { chain } = await authorizationService.enforce(identity, resource, 'SHARE', { auditAction: 'SHARE', req });

    await permission.deleteOne();
    await AuditLogService.record({
      identity, resource: { type: chain[0].type, id: chain[0].id, name: chain[0].name },
      action: 'SHARE', result: 'SUCCESS', req,
      metadata: { change: 'REVOKE', effect: permission.effect, actions: permission.actions, subjectType: permission.subjectType },
    });
  },

  validActions(actions) {
    if (!Array.isArray(actions) || actions.length === 0) throw BadRequest('actions must be a non-empty array.');
    const unique = [...new Set(actions)];
    if (unique.some((a) => !ACTIONS.includes(a))) throw BadRequest(`actions must be among: ${ACTIONS.join(', ')}.`);
    return unique;
  },
};
