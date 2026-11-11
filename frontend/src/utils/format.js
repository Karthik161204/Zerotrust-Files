export function formatBytes(n) {
  if (n == null) return '--';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${units[i]}`;
}

export const formatDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

export const formatDateTime = (d) =>
  new Date(d).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const typeLabel = (item) => (item.type === 'folder' ? 'Folder' : (item.extension || 'file').toUpperCase());

const titleCase = (s) => s.charAt(0) + s.slice(1).toLowerCase();
export const permissionText = (actions) => actions.map(titleCase).join(', ');

/** What the signed-in user is to this item: Owner, or the actions they were granted. */
export const accessLabel = (item, userId) =>
  item.ownerId === userId ? 'Owner' : item.permissions.length ? permissionText(item.permissions) : '—';
