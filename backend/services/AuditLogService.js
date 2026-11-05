import { AuditLog } from '../models/AuditLog.js';
import { escapeRegex } from '../utils/validation.js';

/**
 * Append-only audit trail. There is intentionally no update or delete here.
 *
 * Writes never throw into the request path: a logging fault must not turn a correct
 * 403 into a 500. Failures are reported to stderr so they are not silent.
 */
const toDoc = ({ identity = null, resource = null, action, result, reason = '', req = null, metadata }) => ({
  actorId: identity?.userId ?? null,
  actorEmail: identity?.email ?? null,
  resourceType: resource?.type ?? 'system',
  resourceId: resource?.id ?? null,
  resourceName: resource?.name ?? '',
  action,
  result,
  reason,
  ip: req?.ip ?? null,
  metadata,
});

export const AuditLogService = {
  async record(entry = {}) {
    try {
      return await AuditLog.create(toDoc(entry));
    } catch (err) {
      console.error('[audit] failed to write audit record:', err.message);
      return null;
    }
  },

  /** Several entries in one write (for example every item removed by a recursive delete). */
  async recordMany(entries) {
    if (!entries.length) return;
    try {
      await AuditLog.insertMany(entries.map(toDoc), { ordered: false });
    } catch (err) {
      console.error('[audit] failed to write audit records:', err.message);
    }
  },

  /** Filterable listing for the activity page and admin log dashboard. */
  async list({ actorId, actorEmail, resourceId, resourceName, action, result, from, to, page = 1, limit = 50 } = {}) {
    const q = {};
    if (actorId) q.actorId = actorId;
    if (actorEmail) q.actorEmail = new RegExp(escapeRegex(actorEmail), 'i');
    if (resourceId) q.resourceId = resourceId;
    if (resourceName) q.resourceName = new RegExp(escapeRegex(resourceName), 'i');
    if (action) q.action = action;
    if (result) q.result = result;
    if (from || to) q.createdAt = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) };

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const [items, total] = await Promise.all([
      AuditLog.find(q).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      AuditLog.countDocuments(q),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  },
};

