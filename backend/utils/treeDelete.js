import { evaluatePolicy } from './policy.js';

const sid = (v) => String(v);

/**
 * Decides whether a whole folder tree may be deleted. Pure: no database.
 * Every folder and file in the tree must pass the SAME DELETE check as a single delete
 * (closest rule wins, explicit DENY beats ALLOW, default deny). One failure blocks everything.
 *
 * targetChain : [folder to delete, its parent, grandparent, ...]  (nodes: { type, id, ownerId, name })
 * folders     : descendant folders  [{ id, parentId, ownerId }]
 * files       : files in the tree   [{ id, folderId, ownerId }]
 * grants      : the caller's user and group grants (any resource)
 */
export function planTreeDelete({ userId, groupIds = [], targetChain, folders, files, grants }) {
  const target = targetChain[0];

  const folderInfo = new Map();
  targetChain.forEach((f, i) => folderInfo.set(sid(f.id), { id: f.id, ownerId: f.ownerId, parentId: targetChain[i + 1]?.id ?? null }));
  folders.forEach((f) => folderInfo.set(sid(f.id), { id: f.id, ownerId: f.ownerId, parentId: f.parentId ?? null }));

  const chainOf = (first, parentFolderId) => {
    const chain = [first];
    let cur = parentFolderId ? folderInfo.get(sid(parentFolderId)) : null;
    for (let depth = 0; cur && depth < 100; depth++) {
      chain.push({ type: 'folder', id: cur.id, ownerId: cur.ownerId });
      cur = cur.parentId ? folderInfo.get(sid(cur.parentId)) : null;
    }
    return chain;
  };
  const allowed = (chain) => evaluatePolicy({ userId, groupIds, chain, grants, action: 'DELETE' }).allowed;

  let blocked = 0;
  const folderIds = [];
  const fileIds = [];

  const nodes = [
    { id: target.id, ownerId: target.ownerId, parentId: targetChain[1]?.id ?? null },
    ...folders.map((f) => ({ id: f.id, ownerId: f.ownerId, parentId: f.parentId })),
  ];
  for (const f of nodes) {
    folderIds.push(f.id);
    if (!allowed(chainOf({ type: 'folder', id: f.id, ownerId: f.ownerId }, f.parentId))) blocked++;
  }
  for (const file of files) {
    fileIds.push(file.id);
    if (!allowed(chainOf({ type: 'file', id: file.id, ownerId: file.ownerId }, file.folderId))) blocked++;
  }
  return { folderIds, fileIds, blocked };
}
