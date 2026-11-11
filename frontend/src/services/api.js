import { DEV_IDENTITY, getDevEmail } from './devIdentity.js';

const BASE = import.meta.env.VITE_API_BASE || '/api';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// CLOUDFLARE ACCESS INTEGRATION POINT:
// In production the browser already carries the Access session, so no identity header is sent.
// `credentials: 'include'` lets that session cookie travel with every request.
function authHeaders(extra = {}) {
  const headers = { ...extra };
  if (DEV_IDENTITY) {
    const email = getDevEmail();
    if (email) headers['X-Dev-User-Email'] = email;
  }
  return headers;
}

async function parseError(res) {
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  const e = body?.error;
  return new ApiError(res.status, e?.code || 'ERROR', e?.message || 'The request failed.', e?.details);
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      headers: authHeaders(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) throw await parseError(res);
  return res.status === 204 ? null : res.json();
}

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  return s.toString() ? `?${s}` : '';
};

export const api = {
  me: () => request('/me'),
  storage: () => request('/me/storage'),
  devUsers: () => request('/dev/users'),

  listRoot: () => request('/folders'),
  getFolder: (id) => request(`/folders/${id}`),
  createFolder: (name, parentId) => request('/folders', { method: 'POST', body: { name, parentId } }),
  renameFolder: (id, name) => request(`/folders/${id}`, { method: 'PATCH', body: { name } }),
  deleteFolder: (id, recursive = false) => request(`/folders/${id}${recursive ? '?recursive=true' : ''}`, { method: 'DELETE' }),

  listFiles: (view, limit) => request(`/files${qs({ view, limit })}`),
  getFile: (id) => request(`/files/${id}`),
  renameFile: (id, name) => request(`/files/${id}`, { method: 'PATCH', body: { name } }),
  deleteFile: (id) => request(`/files/${id}`, { method: 'DELETE' }),

  getPermissions: (type, id) => request(`/permissions/${id}${qs({ type })}`),
  setPermission: (body) => request('/permissions', { method: 'POST', body }),
  revokePermission: (id) => request(`/permissions/${id}`, { method: 'DELETE' }),

  activity: (params) => request(`/activity${qs(params)}`),

  admin: {
    overview: () => request('/admin/overview'),
    users: (params) => request(`/admin/users${qs(params)}`),
    createUser: (body) => request('/admin/users', { method: 'POST', body }),
    updateUser: (id, body) => request(`/admin/users/${id}`, { method: 'PATCH', body }),
    groups: () => request('/admin/groups'),
    createGroup: (body) => request('/admin/groups', { method: 'POST', body }),
    updateGroup: (id, body) => request(`/admin/groups/${id}`, { method: 'PATCH', body }),
    deleteGroup: (id) => request(`/admin/groups/${id}`, { method: 'DELETE' }),
    files: (params) => request(`/admin/files${qs(params)}`),
    permissions: (params) => request(`/admin/permissions${qs(params)}`),
    logs: (params) => request(`/admin/logs${qs(params)}`),
    securityEvents: (days) => request(`/admin/security-events${qs({ days })}`),
    settings: () => request('/admin/settings'),
  },
};

/** Multipart upload with progress. The target folder is authorized server-side before the body is read. */
export function uploadFile(folderId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/files?folderId=${encodeURIComponent(folderId)}`);
    xhr.withCredentials = true;
    Object.entries(authHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK', 'Upload failed. Check your connection and try again.'));
    xhr.onload = () => {
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body);
      const e = body?.error;
      reject(new ApiError(xhr.status, e?.code || 'ERROR', e?.message || 'Upload failed.', e?.details));
    };
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

/**
 * Two steps, as designed: (1) ask for a short-lived download request (authorization check),
 * (2) redeem it. Fetching with headers and saving the blob keeps the identity attached.
 * Development mechanism today; the Cloudflare Worker flow replaces step 2 later.
 */
export async function downloadFile(fileId) {
  const issued = await request(`/files/${fileId}/download-request`, { method: 'POST' });
  let res;
  try {
    res = await fetch(issued.downloadUrl.replace(/^\/api/, BASE), { credentials: 'include', headers: authHeaders() });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) throw await parseError(res);

  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = issued.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
