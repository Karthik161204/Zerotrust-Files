import { AuditLogService } from '../services/AuditLogService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AUDIT_ACTIONS, AUDIT_RESULTS } from '../utils/constants.js';
import { auditDto } from '../utils/serializers.js';
import { parsePaging, requireEnum } from '../utils/validation.js';

// GET /api/activity?action=&result=&page=&limit=   -> the CALLER's own activity only
export const myActivity = asyncHandler(async (req, res) => {
  const { limit, page } = parsePaging(req.query, { defaultLimit: 25, maxLimit: 100 });
  const result = await AuditLogService.list({
    actorId: req.identity.userId,
    action: req.query.action === undefined ? undefined : requireEnum(req.query.action, AUDIT_ACTIONS, 'action'),
    result: req.query.result === undefined ? undefined : requireEnum(req.query.result, AUDIT_RESULTS, 'result'),
    page,
    limit,
  });
  res.json({ items: result.items.map(auditDto), total: result.total, page: result.page, limit: result.limit });
});
