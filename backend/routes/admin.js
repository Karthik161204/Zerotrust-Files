import { Router } from 'express';
import * as c from '../controllers/adminController.js';
import { requireAdmin } from '../middleware/identity.js';

const r = Router();
r.use(requireAdmin); // every /api/admin route: authenticated AND admin role

r.get('/overview', c.overview);

r.get('/users', c.listUsers);
r.post('/users', c.createUser);
r.patch('/users/:id', c.updateUser);
r.put('/users/:id/groups', c.setUserGroups);

r.get('/groups', c.listGroups);
r.post('/groups', c.createGroup);
r.patch('/groups/:id', c.updateGroup);
r.delete('/groups/:id', c.deleteGroup);

r.get('/files', c.listFiles);
r.get('/permissions', c.listPermissions);
r.get('/logs', c.listLogs);
r.get('/security-events', c.securityEvents);
r.get('/settings', c.settings);

export default r;
