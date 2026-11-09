import { Router } from 'express';
import { createFolder, deleteFolder, getFolder, listRoot, renameFolder } from '../controllers/folderController.js';

const r = Router();
r.get('/', listRoot);
r.post('/', createFolder);
r.get('/:id', getFolder);
r.patch('/:id', renameFolder);
r.delete('/:id', deleteFolder);
export default r;
