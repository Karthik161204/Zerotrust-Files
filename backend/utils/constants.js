export const ACTIONS = ['READ', 'WRITE', 'DELETE', 'SHARE'];
export const EFFECTS = ['ALLOW', 'DENY'];
export const RESOURCE_TYPES = ['file', 'folder'];
export const SUBJECT_TYPES = ['user', 'group'];
export const ROLES = ['user', 'admin'];
export const USER_STATUSES = ['active', 'suspended'];

export const AUDIT_ACTIONS = ['UPLOAD', 'DOWNLOAD', 'DELETE', 'RENAME', 'SHARE', 'VIEW', 'CREATE_FOLDER', 'ADMIN_ACCESS', 'ADMIN_CHANGE'];
export const AUDIT_RESULTS = ['SUCCESS', 'DENIED', 'FAILED'];

export const DOWNLOAD_STATUSES = ['PENDING', 'USED', 'EXPIRED', 'REVOKED'];
