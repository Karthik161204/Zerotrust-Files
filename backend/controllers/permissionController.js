import { authorizationService as authz } from '../services/AuthorizationService.js';
import { PermissionService } from '../services/PermissionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { EFFECTS, RESOURCE_TYPES, SUBJECT_TYPES } from '../utils/constants.js';
import { requireEnum, requireId } from '../utils/validation.js';

// GET /api/permissions/:resourceId?type=file|folder   (needs SHARE)
export const getPermissions = asyncHandler(async (req, res) => {
  const type = requireEnum(req.query.type, RESOURCE_TYPES, 'type');
  const id = requireId(req.params.resourceId, 'resource id');
  const { chain } = await authz.enforce(req.identity, { type, id }, 'SHARE', { auditAction: 'SHARE', req });

  res.json({
    resource: { type, id, name: chain[0].name },
    grants: await PermissionService.describe(chain),
    directory: await PermissionService.directory(),
  });
});

// POST /api/permissions { resourceType, resourceId, subjectType, subjectId, actions[], effect? }
export const setPermission = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const input = {
    resourceType: requireEnum(body.resourceType, RESOURCE_TYPES, 'resourceType'),
    resourceId: requireId(body.resourceId, 'resourceId'),
    subjectType: requireEnum(body.subjectType, SUBJECT_TYPES, 'subjectType'),
    subjectId: requireId(body.subjectId, 'subjectId'),
    actions: PermissionService.validActions(body.actions),
    effect: body.effect === undefined ? 'ALLOW' : requireEnum(body.effect, EFFECTS, 'effect'),
  };
  const permission = await PermissionService.upsert(req.identity, input, req);
  res.status(200).json(permission);
});

// DELETE /api/permissions/:id  (revoke one grant; needs SHARE on its resource)
export const revokePermission = asyncHandler(async (req, res) => {
  await PermissionService.revoke(req.identity, requireId(req.params.id, 'permission id'), req);
  res.status(204).end();
});
