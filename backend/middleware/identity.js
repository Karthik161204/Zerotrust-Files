import { AuditLogService } from '../services/AuditLogService.js';
import { IdentityService } from '../services/IdentityService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Forbidden } from '../utils/errors.js';

// Step 1 of the authorization flow: establish WHO is calling (401 if unknown).
// This does NOT decide what they may do.
export const authenticate = asyncHandler(async (req, _res, next) => {
  req.identity = await IdentityService.resolve(req);
  next();
});

// Gate for /api/admin/*. Admin role = may use admin screens. It is NOT a file-access bypass.
// Attempts by non-admins are recorded and show up as security events.
export const requireAdmin = asyncHandler(async (req, _res, next) => {
  if (req.identity?.role === 'admin') return next();
  await AuditLogService.record({
    identity: req.identity, action: 'ADMIN_ACCESS', result: 'DENIED', reason: 'NOT_ADMIN', req,
    resource: { type: 'system', id: null, name: `${req.method} ${req.originalUrl.split('?')[0]}` },
  });
  next(Forbidden('Administrator access is required.'));
});
