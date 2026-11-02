const id = (v) => (v == null ? null : String(v));

export const folderDto = (f, permissions) => ({
  id: id(f._id),
  type: 'folder',
  name: f.name,
  parentId: id(f.parentId),
  ownerId: id(f.ownerId),
  createdAt: f.createdAt,
  updatedAt: f.updatedAt,
  permissions,
});

export const fileDto = (f, permissions) => ({
  id: id(f._id),
  type: 'file',
  name: f.name,
  extension: f.extension,
  mimeType: f.mimeType,
  size: f.size,
  folderId: id(f.folderId),
  ownerId: id(f.ownerId),
  createdAt: f.createdAt,
  updatedAt: f.updatedAt,
  permissions, // what the CALLER may do, so the UI can show only valid buttons
});

export const auditDto = (a) => ({
  id: id(a._id ?? a.id),
  action: a.action,
  result: a.result,
  reason: a.reason,
  resourceType: a.resourceType,
  resourceId: id(a.resourceId),
  resourceName: a.resourceName,
  actorEmail: a.actorEmail,
  createdAt: a.createdAt,
});
