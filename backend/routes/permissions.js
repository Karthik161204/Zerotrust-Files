import { Router } from 'express';
import { getPermissions, revokePermission, setPermission } from '../controllers/permissionController.js';

const r = Router();
r.get('/:resourceId', getPermissions);
r.post('/', setPermission);
r.delete('/:id', revokePermission);
export default r;
