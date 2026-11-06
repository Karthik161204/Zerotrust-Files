import { AuditLog } from '../models/AuditLog.js';
import { buildEvents } from '../utils/securityEvents.js';

const DAY = 24 * 60 * 60 * 1000;

export const SecurityEventService = {
  /** Security events derived from DENIED audit entries in the last `days` days (newest first). */
  async list({ days = 7, type, limit = 100 } = {}) {
    const since = new Date(Date.now() - days * DAY);
    const denied = await AuditLog.find({ result: 'DENIED', createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(2000)
      .lean();
    let events = buildEvents(denied);
    if (type) events = events.filter((e) => e.type === type);
    return events.slice(0, limit);
  },
};
