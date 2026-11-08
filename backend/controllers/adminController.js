import { AdminService } from '../services/AdminService.js';
import { AuditLogService } from '../services/AuditLogService.js';
import { SecurityEventService } from '../services/SecurityEventService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AUDIT_ACTIONS, AUDIT_RESULTS, RESOURCE_TYPES, ROLES, USER_STATUSES } from '../utils/constants.js';
import { BadRequest } from '../utils/errors.js';
import { auditDto } from '../utils/serializers.js';
import { EVENT_TYPES } from '../utils/securityEvents.js';
import {
  optionalText, parseDate, parsePaging, requireEnum, requireId, validateEmail, validateName,
} from '../utils/validation.js';

const userDto = (u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt });
const groupDto = (g) => ({ id: String(g._id), name: g.name, description: g.description, createdAt: g.createdAt });
const opt = (value, fn) => (value === undefined || value === '' ? undefined : fn(value));

export const overview = asyncHandler(async (_req, res) => res.json(await AdminService.overview()));

// ---- users ----
export const listUsers = asyncHandler(async (_req, res) => res.json({ users: await AdminService.listUsers() }));

export const createUser = asyncHandler(async (req, res) => {
  const b = req.body ?? {};
  const input = {
    name: validateName(b.name, 'Name'),
    email: validateEmail(b.email),
    role: b.role === undefined ? 'user' : requireEnum(b.role, ROLES, 'role'),
    status: b.status === undefined ? 'active' : requireEnum(b.status, USER_STATUSES, 'status'),
  };
  res.status(201).json(userDto(await AdminService.createUser(req.identity, input, req)));
});

export const updateUser = asyncHandler(async (req, res) => {
  const b = req.body ?? {};
  const changes = {};
  if (b.name !== undefined) changes.name = validateName(b.name, 'Name');
  if (b.role !== undefined) changes.role = requireEnum(b.role, ROLES, 'role');
  if (b.status !== undefined) changes.status = requireEnum(b.status, USER_STATUSES, 'status');
  if (Object.keys(changes).length === 0) throw BadRequest('Nothing to update.');
  res.json(userDto(await AdminService.updateUser(req.identity, requireId(req.params.id, 'user id'), changes, req)));
});

export const setUserGroups = asyncHandler(async (req, res) => {
  const groupIds = req.body?.groupIds;
  if (!Array.isArray(groupIds)) throw BadRequest('groupIds must be an array.');
  await AdminService.setUserGroups(req.identity, requireId(req.params.id, 'user id'), groupIds.map((g) => requireId(g, 'group id')), req);
  res.status(204).end();
});

// ---- groups ----
export const listGroups = asyncHandler(async (_req, res) => res.json({ groups: await AdminService.listGroups() }));

export const createGroup = asyncHandler(async (req, res) => {
  const input = { name: validateName(req.body?.name, 'Group name', 80), description: optionalText(req.body?.description, 'Description') };
  res.status(201).json(groupDto(await AdminService.createGroup(req.identity, input, req)));
});

export const updateGroup = asyncHandler(async (req, res) => {
  const b = req.body ?? {};
  const changes = {};
  if (b.name !== undefined) changes.name = validateName(b.name, 'Group name', 80);
  if (b.description !== undefined) changes.description = optionalText(b.description, 'Description');
  if (Object.keys(changes).length === 0) throw BadRequest('Nothing to update.');
  res.json(groupDto(await AdminService.updateGroup(req.identity, requireId(req.params.id, 'group id'), changes, req)));
});

export const deleteGroup = asyncHandler(async (req, res) => {
  await AdminService.deleteGroup(req.identity, requireId(req.params.id, 'group id'), req);
  res.status(204).end();
});

// ---- inventories ----
export const listFiles = asyncHandler(async (req, res) => {
  const { page, limit } = parsePaging(req.query, { defaultLimit: 25, maxLimit: 100 });
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  res.json(await AdminService.listFiles({ q, page, limit }));
});

export const listPermissions = asyncHandler(async (req, res) => {
  const { page, limit } = parsePaging(req.query, { defaultLimit: 25, maxLimit: 100 });
  const resourceType = opt(req.query.resourceType, (v) => requireEnum(v, RESOURCE_TYPES, 'resourceType'));
  res.json(await AdminService.listPermissions({ resourceType, page, limit }));
});

// ---- audit logs + security events ----
export const listLogs = asyncHandler(async (req, res) => {
  const { page, limit } = parsePaging(req.query, { defaultLimit: 50, maxLimit: 200 });
  const text = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : undefined);
  const result = await AuditLogService.list({
    actorEmail: text(req.query.user),
    resourceName: text(req.query.resource),
    action: opt(req.query.action, (v) => requireEnum(v, AUDIT_ACTIONS, 'action')),
    result: opt(req.query.result, (v) => requireEnum(v, AUDIT_RESULTS, 'result')),
    from: parseDate(req.query.from, 'from'),
    to: parseDate(req.query.to, 'to'),
    page,
    limit,
  });
  res.json({ items: result.items.map(auditDto), total: result.total, page: result.page, limit: result.limit });
});

export const securityEvents = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 90);
  const type = opt(req.query.type, (v) => requireEnum(v, Object.keys(EVENT_TYPES), 'type'));
  res.json({ days, events: await SecurityEventService.list({ days, type, limit: 200 }) });
});

export const settings = (_req, res) => res.json(AdminService.settings());
