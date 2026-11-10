/**
 * End-to-end API tests: real Express app + real MongoDB (in-memory) + local dev storage.
 * Covers the five demo scenarios and the main authorization rules.
 *
 *   npm install
 *   npm run test:integration      (the first run downloads a MongoDB binary)
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

const A = 'alice@example.com';
const B = 'bob@example.com';
const C = 'charlie@example.com';

let mongod, server, base, storageDir, mongoose, M;
const id = {}; // ids of seeded users, folders, files

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PDF = Buffer.from('%PDF-1.4\n% integration test file\n%%EOF\n');

async function call(as, method, p, { json, form } = {}) {
  const headers = {};
  if (as) headers['X-Dev-User-Email'] = as;
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (form) body = form;
  const res = await fetch(`${base}${p}`, { method, headers, body });
  const buffer = Buffer.from(await res.arrayBuffer());
  const isJson = (res.headers.get('content-type') || '').includes('application/json') && buffer.length > 0;
  return { status: res.status, headers: res.headers, buffer, body: isJson ? JSON.parse(buffer.toString()) : null };
}

const upload = (as, folderId, name, content, type = 'application/pdf') => {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), name);
  return call(as, 'POST', `/files?folderId=${folderId}`, { form });
};

async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(50); }
  return null;
}
const audit = (q) => waitFor(() => M.AuditLog.findOne(q).lean());
const names = (r) => r.body.folders.map((f) => f.name);

before(async () => {
  mongod = await MongoMemoryServer.create();
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ztf-int-'));
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: mongod.getUri(), DEV_IDENTITY_ENABLED: 'true', CLOUDFLARE_ACCESS_ENABLED: 'false',
    STORAGE_PROVIDER: 'local-dev', STORAGE_LOCAL_DIR: storageDir, DOWNLOAD_TTL_SECONDS: '1',
    RATE_LIMIT_MAX: '100000', RATE_LIMIT_SENSITIVE_MAX: '100000',
  });

  const { validateConfig } = await import('../../config/env.js');
  validateConfig();
  await (await import('../../config/db.js')).connectDb();
  mongoose = (await import('mongoose')).default;
  M = {
    User: (await import('../../models/User.js')).User,
    Group: (await import('../../models/Group.js')).Group,
    UserGroup: (await import('../../models/UserGroup.js')).UserGroup,
    Folder: (await import('../../models/Folder.js')).Folder,
    Permission: (await import('../../models/Permission.js')).Permission,
    AuditLog: (await import('../../models/AuditLog.js')).AuditLog,
  };
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  // Same shape as the demo seed.
  const [alice, bob, charlie] = await M.User.create([
    { name: 'Alice', email: A }, { name: 'Bob', email: B }, { name: 'Charlie', email: C, role: 'admin' },
  ]);
  const [admins, research, students] = await M.Group.create([{ name: 'Administrators' }, { name: 'Research' }, { name: 'Students' }]);
  await M.UserGroup.create([
    { userId: alice._id, groupId: research._id }, { userId: bob._id, groupId: students._id }, { userId: charlie._id, groupId: admins._id },
  ]);
  const [fResearch, fCollege, fAdmin] = await M.Folder.create(
    ['Research', 'College', 'Admin'].map((name) => ({ name, parentId: null, ownerId: charlie._id }))
  );
  const grant = (rt, r, st, s, actions, effect = 'ALLOW') => ({ resourceType: rt, resourceId: r._id, subjectType: st, subjectId: s._id, actions, effect, grantedBy: charlie._id });
  await M.Permission.create([
    grant('folder', fResearch, 'user', alice, ['READ']), grant('folder', fResearch, 'group', research, ['READ']),
    grant('folder', fCollege, 'user', bob, ['READ']), grant('folder', fCollege, 'group', students, ['READ']),
    grant('folder', fResearch, 'group', admins, ['READ', 'WRITE']), grant('folder', fCollege, 'group', admins, ['READ', 'WRITE']),
    grant('folder', fAdmin, 'group', admins, ['READ', 'WRITE']),
  ]);
  Object.assign(id, { alice: String(alice._id), bob: String(bob._id), charlie: String(charlie._id),
    research: String(fResearch._id), college: String(fCollege._id), admin: String(fAdmin._id) });

  const { createApp } = await import('../../app.js');
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;

  // Files are created through the API (Charlie owns them), which also exercises uploads.
  for (const [key, folder, name] of [
    ['researchPdf', id.research, 'research.pdf'], ['confidential', id.research, 'confidential-report.pdf'],
    ['dbms', id.college, 'dbms.pdf'], ['os', id.college, 'operating-systems.pdf'], ['adminReport', id.admin, 'admin-report.pdf'],
  ]) {
    const r = await upload(C, folder, name, PDF);
    assert.equal(r.status, 201, `seed upload ${name}: ${JSON.stringify(r.body)}`);
    id[key] = r.body.id;
  }
  await M.Permission.create(grant('file', { _id: id.confidential }, 'user', { _id: id.alice }, ['READ']));
  await M.Permission.create(grant('file', { _id: id.confidential }, 'user', { _id: id.bob }, ['READ', 'WRITE', 'DELETE', 'SHARE'], 'DENY'));
});

after(async () => {
  server?.closeAllConnections?.();
  server?.close();
  await mongoose?.disconnect();
  await mongod?.stop();
  if (storageDir) fs.rmSync(storageDir, { recursive: true, force: true });
});

test('identity: no identity -> 401, unknown user -> 403 NOT_PROVISIONED, known user -> /me', async () => {
  assert.equal((await call(null, 'GET', '/me')).status, 401);
  const ghost = await call('ghost@example.com', 'GET', '/me');
  assert.equal(ghost.status, 403);
  assert.equal(ghost.body.error.code, 'NOT_PROVISIONED');
  const me = await call(A, 'GET', '/me');
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.groups.map((g) => g.name), ['Research']);
});

test('Scenario 1: Alice sees Research, not Admin, and is denied Admin directly', async () => {
  assert.deepEqual(names(await call(A, 'GET', '/folders')), ['Research']);
  const denied = await call(A, 'GET', `/folders/${id.admin}`);
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, 'FORBIDDEN');
  assert.ok(await audit({ actorEmail: A, action: 'VIEW', result: 'DENIED', resourceName: 'Admin' }));
  const inside = await call(A, 'GET', `/folders/${id.research}`);
  assert.deepEqual(inside.body.files.map((f) => f.name), ['confidential-report.pdf', 'research.pdf']);
  assert.deepEqual(inside.body.folder.permissions, ['READ']);
});

test('Scenario 2: Bob sees College, not Research', async () => {
  assert.deepEqual(names(await call(B, 'GET', '/folders')), ['College']);
  assert.equal((await call(B, 'GET', `/folders/${id.research}`)).status, 403);
  assert.equal((await call(B, 'GET', `/folders/${id.college}`)).status, 200);
});

test('Scenario 3: Bob requesting a Research file gets 403 and a DENIED audit record', async () => {
  const r = await call(B, 'POST', `/files/${id.researchPdf}/download-request`);
  assert.equal(r.status, 403);
  assert.equal(r.body.error.details.reason, 'NO_MATCHING_GRANT');
  assert.ok(await audit({ actorEmail: B, resourceName: 'research.pdf', action: 'DOWNLOAD', result: 'DENIED' }));
  assert.equal((await call(B, 'GET', `/files/${id.researchPdf}`)).status, 403);
});

test('explicit file-level DENY beats the folder grant', async () => {
  const r = await call(B, 'POST', `/files/${id.confidential}/download-request`);
  assert.equal(r.status, 403);
  assert.equal(r.body.error.details.reason, 'EXPLICIT_DENY');
  assert.equal((await call(A, 'POST', `/files/${id.confidential}/download-request`)).status, 201);
});

test('Scenario 4: Alice downloads; the request is single-use; success is audited', async () => {
  const issued = await call(A, 'POST', `/files/${id.researchPdf}/download-request`);
  assert.equal(issued.status, 201);
  assert.equal(issued.body.mechanism, 'dev-local');
  const url = issued.body.downloadUrl.replace(/^\/api/, '');

  const file = await call(A, 'GET', url);
  assert.equal(file.status, 200);
  assert.match(file.headers.get('content-disposition'), /^attachment;/);
  assert.equal(file.headers.get('cache-control'), 'private, no-store');
  assert.ok(file.buffer.subarray(0, 4).equals(Buffer.from('%PDF')));
  assert.ok(await audit({ actorEmail: A, resourceName: 'research.pdf', action: 'DOWNLOAD', result: 'SUCCESS' }));

  const again = await call(A, 'GET', url);
  assert.equal(again.status, 403);
  assert.equal(again.body.error.code, 'DOWNLOAD_ALREADY_USED');
});

test('a download request is bound to the user it was issued to', async () => {
  const issued = await call(A, 'POST', `/files/${id.researchPdf}/download-request`);
  const stolen = await call(B, 'GET', issued.body.downloadUrl.replace(/^\/api/, ''));
  assert.equal(stolen.status, 403);
  assert.ok(await audit({ actorEmail: B, action: 'DOWNLOAD', result: 'DENIED', reason: 'DOWNLOAD_USER_MISMATCH' }));
});

test('Scenario 5: an expired download request returns 403 DOWNLOAD_EXPIRED and is audited', async () => {
  const issued = await call(A, 'POST', `/files/${id.researchPdf}/download-request`);
  await sleep(1300); // DOWNLOAD_TTL_SECONDS=1
  const r = await call(A, 'GET', issued.body.downloadUrl.replace(/^\/api/, ''));
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'DOWNLOAD_EXPIRED');
  assert.match(r.body.error.message, /no longer valid/);
  assert.ok(await audit({ actorEmail: A, action: 'DOWNLOAD', result: 'DENIED', reason: 'DOWNLOAD_EXPIRED' }));
  assert.equal((await call(A, 'GET', '/downloads/not-a-real-token')).status, 404);
});

test('uploads: authorized before parsing; type and content validated; duplicates rejected', async () => {
  const denied = await upload(B, id.research, 'sneaky.pdf', PDF);
  assert.equal(denied.status, 403);
  assert.ok(await audit({ actorEmail: B, action: 'UPLOAD', result: 'DENIED', resourceName: 'Research' }));

  assert.equal((await upload(C, id.research, 'page.pdf', '<html>not a pdf</html>')).status, 415);
  assert.equal((await upload(C, id.research, 'tool.exe', 'MZ....', 'application/octet-stream')).status, 415);
  const dup = await upload(C, id.research, 'research.pdf', PDF);
  assert.equal(dup.status, 409);
});

test('sharing: needs SHARE, and you cannot grant what you do not hold', async () => {
  const body = (subject, actions) => ({ resourceType: 'file', resourceId: id.researchPdf, subjectType: 'user', subjectId: subject, actions });
  assert.equal((await call(A, 'POST', '/permissions', { json: body(id.bob, ['READ']) })).status, 403); // Alice has READ only

  const give = await call(C, 'POST', '/permissions', { json: body(id.alice, ['READ', 'SHARE']) });
  assert.equal(give.status, 200);
  const escalate = await call(A, 'POST', '/permissions', { json: body(id.bob, ['WRITE']) });
  assert.equal(escalate.status, 403);
  assert.ok(await audit({ actorEmail: A, action: 'SHARE', result: 'DENIED', reason: 'CANNOT_GRANT_UNHELD_ACTION' }));

  const ok = await call(A, 'POST', '/permissions', { json: body(id.bob, ['READ']) });
  assert.equal(ok.status, 200);
  assert.equal((await call(B, 'GET', `/files/${id.researchPdf}`)).status, 200); // file-level grant now lets Bob in
});

test('an explicit DENY removes a file from listings and details', async () => {
  const deny = await call(C, 'POST', '/permissions', { json: { resourceType: 'file', resourceId: id.os, subjectType: 'user', subjectId: id.bob, actions: ['READ'], effect: 'DENY' } });
  assert.equal(deny.status, 200);
  assert.equal((await call(B, 'GET', `/files/${id.os}`)).status, 403);
  const listing = await call(B, 'GET', `/folders/${id.college}`);
  assert.deepEqual(listing.body.files.map((f) => f.name), ['dbms.pdf']);
  const owner = await call(C, 'POST', '/permissions', { json: { resourceType: 'file', resourceId: id.os, subjectType: 'user', subjectId: id.charlie, actions: ['READ'], effect: 'DENY' } });
  assert.equal(owner.status, 400); // cannot deny the owner
});

test('folders and files: create, validation, rename rules, non-empty delete', async () => {
  const created = await call(A, 'POST', '/folders', { json: { name: 'Personal', parentId: null } });
  assert.equal(created.status, 201);
  assert.ok(names(await call(A, 'GET', '/folders')).includes('Personal'));
  assert.ok(!names(await call(B, 'GET', '/folders')).includes('Personal'));
  assert.equal((await call(A, 'POST', '/folders', { json: { name: '../x', parentId: null } })).status, 400);
  assert.equal((await call(A, 'POST', '/folders', { json: { name: 'Personal', parentId: null } })).status, 409);

  assert.equal((await call(C, 'PATCH', `/files/${id.dbms}`, { json: { name: 'dbms.txt' } })).status, 400); // extension fixed
  assert.equal((await call(C, 'PATCH', `/files/${id.dbms}`, { json: { name: 'dbms-notes.pdf' } })).status, 200);
  assert.equal((await call(C, 'DELETE', `/folders/${id.college}`)).status, 409); // not empty

  const gone = await call(C, 'DELETE', `/files/${id.adminReport}`);
  assert.equal(gone.status, 204);
  assert.equal((await call(C, 'GET', `/files/${id.adminReport}`)).status, 404);
});

test('recursive folder delete is all-or-nothing and audited per item', async () => {
  const shared = (await call(A, 'POST', '/folders', { json: { name: 'Shared', parentId: null } })).body;
  const sub = (await call(A, 'POST', '/folders', { json: { name: 'Sub', parentId: shared.id } })).body;
  const keep = (await upload(A, shared.id, 'keep.txt', 'hello', 'text/plain')).body;
  const inner = (await upload(A, sub.id, 'inner.txt', 'hi', 'text/plain')).body;
  assert.ok(keep.id && inner.id);

  assert.equal((await call(A, 'DELETE', `/folders/${shared.id}`)).status, 409); // not empty, no flag

  // Bob may delete in the folder, but is explicitly denied DELETE on one file inside it.
  const perm = (resourceType, resourceId, actions, effect) => call(A, 'POST', '/permissions',
    { json: { resourceType, resourceId, subjectType: 'user', subjectId: id.bob, actions, effect } });
  assert.equal((await perm('folder', shared.id, ['READ', 'WRITE', 'DELETE'], 'ALLOW')).status, 200);
  assert.equal((await perm('file', keep.id, ['DELETE'], 'DENY')).status, 200);

  const blocked = await call(B, 'DELETE', `/folders/${shared.id}?recursive=true`);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'DELETE_BLOCKED');
  assert.equal(blocked.body.error.details.blocked, 1);
  assert.equal((await call(A, 'GET', `/files/${keep.id}`)).status, 200); // nothing was deleted
  assert.equal((await call(A, 'GET', `/files/${inner.id}`)).status, 200);

  assert.equal((await call(A, 'DELETE', `/folders/${shared.id}?recursive=maybe`)).status, 400);
  assert.equal((await call(A, 'DELETE', `/folders/${shared.id}?recursive=true`)).status, 204);
  for (const gone of [keep.id, inner.id]) assert.equal((await call(A, 'GET', `/files/${gone}`)).status, 404);
  assert.equal((await call(A, 'GET', `/folders/${sub.id}`)).status, 404);
  assert.ok(await audit({ actorEmail: A, action: 'DELETE', result: 'SUCCESS', resourceName: 'inner.txt' }));
  assert.ok(await audit({ actorEmail: A, action: 'DELETE', result: 'SUCCESS', resourceName: 'Shared', 'metadata.recursive': true }));
  assert.ok(await audit({ actorEmail: B, action: 'DELETE', result: 'DENIED', reason: 'DESCENDANT_DELETE_DENIED' }));
});

test('admin: non-admins are refused and recorded; admins can manage metadata but not lock themselves out', async () => {
  const refused = await call(B, 'GET', '/admin/overview');
  assert.equal(refused.status, 403);
  assert.ok(await audit({ actorEmail: B, action: 'ADMIN_ACCESS', result: 'DENIED', reason: 'NOT_ADMIN' }));

  const overview = await call(C, 'GET', '/admin/overview');
  assert.equal(overview.status, 200);
  assert.equal(overview.body.totalUsers, 3);
  assert.ok(overview.body.deniedRequests > 0);

  assert.equal((await call(C, 'PATCH', `/admin/users/${id.charlie}`, { json: { role: 'user' } })).status, 400);
  const made = await call(C, 'POST', '/admin/users', { json: { name: 'Dana', email: 'dana@example.com' } });
  assert.equal(made.status, 201);
  assert.equal((await call(C, 'POST', '/admin/users', { json: { name: 'Dana', email: 'dana@example.com' } })).status, 409);
  assert.ok(await audit({ actorEmail: C, action: 'ADMIN_CHANGE', result: 'SUCCESS' }));
});

test('admin: logs are filterable and security events reflect the denials above', async () => {
  const logs = await call(C, 'GET', '/admin/logs?user=bob&result=DENIED');
  assert.equal(logs.status, 200);
  assert.ok(logs.body.items.length >= 3);
  assert.ok(logs.body.items.every((l) => l.actorEmail === B && l.result === 'DENIED'));

  const ev = await call(C, 'GET', '/admin/security-events?days=1');
  const types = new Set(ev.body.events.map((e) => e.type));
  for (const t of ['UNAUTHORIZED_ACCESS', 'EXPIRED_DOWNLOAD', 'MULTIPLE_DENIED', 'UNAUTHORIZED_ADMIN']) assert.ok(types.has(t), `missing ${t}`);

  const files = await call(C, 'GET', '/admin/files');
  assert.ok(files.body.items.every((f) => !('storageKey' in f))); // metadata only
  assert.equal((await call(C, 'GET', '/admin/logs?result=NOPE')).status, 400);
});
