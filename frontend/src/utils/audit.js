const DONE = {
  UPLOAD: 'Uploaded', DOWNLOAD: 'Downloaded', DELETE: 'Deleted', RENAME: 'Renamed',
  SHARE: 'Changed sharing for', VIEW: 'Viewed', CREATE_FOLDER: 'Created folder', ADMIN_CHANGE: 'Administrative change:',
};
const TRY = {
  UPLOAD: 'upload', DOWNLOAD: 'download', DELETE: 'delete', RENAME: 'rename',
  SHARE: 'change sharing for', VIEW: 'view', CREATE_FOLDER: 'create folder',
  ADMIN_ACCESS: 'use the admin area', ADMIN_CHANGE: 'make an administrative change to',
};
const REASONS = {
  NOT_ADMIN: 'Administrator role required',
  NO_MATCHING_GRANT: 'No permission has been granted',
  EXPLICIT_DENY: 'Access is explicitly denied',
  DOWNLOAD_EXPIRED: 'Download request expired',
  DOWNLOAD_ALREADY_USED: 'Download request already used',
  DOWNLOAD_REVOKED: 'Download request revoked',
  DOWNLOAD_USER_MISMATCH: 'Request belongs to another user',
  INVALID_DOWNLOAD_TOKEN: 'Invalid download request',
  CANNOT_GRANT_UNHELD_ACTION: 'Cannot grant a permission you do not hold',
  NAME_CONFLICT: 'Name already in use',
  INVALID_FILE: 'File type or contents not allowed',
  NOT_EMPTY: 'Folder is not empty',
  DESCENDANT_DELETE_DENIED: 'Not allowed to delete everything inside',
  CHANGED_DURING_DELETE: 'Folder changed while deleting',
  STORAGE_ERROR: 'Storage error',
  STREAM_ERROR: 'Transfer interrupted',
  ADMIN_REQUIRED: 'Administrator role required',
};

export const reasonText = (reason) => REASONS[reason] || '';

export function describeActivity(entry) {
  const name = entry.resourceName || 'an item';
  if (entry.result === 'DENIED') return `Access denied: ${name}`;
  if (entry.result === 'FAILED') return `Failed to ${TRY[entry.action] || entry.action.toLowerCase()} ${name}`;
  return `${DONE[entry.action] || entry.action} ${name}`;
}
