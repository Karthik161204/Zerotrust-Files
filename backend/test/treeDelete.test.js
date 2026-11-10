import test from 'node:test';
import assert from 'node:assert/strict';
import { planTreeDelete } from '../utils/treeDelete.js';

// Tree:  Top (owner o) / Sub / (f1 in Top, f2 in Sub)
const o = 'u-owner';
const me = 'u-me';
const targetChain = [{ type: 'folder', id: 'Top', ownerId: o, name: 'Top' }];
const folders = [{ id: 'Sub', parentId: 'Top', ownerId: o }];
const files = [{ id: 'f1', folderId: 'Top', ownerId: o }, { id: 'f2', folderId: 'Sub', ownerId: o }];
const grant = (resourceType, resourceId, actions, effect = 'ALLOW') => ({ resourceType, resourceId, subjectType: 'user', subjectId: me, actions, effect });
const plan = (userId, grants) => planTreeDelete({ userId, groupIds: [], targetChain, folders, files, grants });

test('the owner of the tree can delete all of it', () => {
  const p = plan(o, []);
  assert.equal(p.blocked, 0);
  assert.deepEqual(p.folderIds, ['Top', 'Sub']);
  assert.deepEqual(p.fileIds, ['f1', 'f2']);
});

test('DELETE granted on the top folder is inherited by everything inside', () => {
  assert.equal(plan(me, [grant('folder', 'Top', ['DELETE'])]).blocked, 0);
});

test('without DELETE anywhere, everything is blocked', () => {
  assert.equal(plan(me, []).blocked, 4);
});

test('one explicit DENY on a single file blocks the whole operation', () => {
  const p = plan(me, [grant('folder', 'Top', ['DELETE']), grant('file', 'f2', ['DELETE'], 'DENY')]);
  assert.equal(p.blocked, 1);
});

test('a DENY on a subfolder blocks it and what is inside it', () => {
  const p = plan(me, [grant('folder', 'Top', ['DELETE']), grant('folder', 'Sub', ['DELETE'], 'DENY')]);
  assert.equal(p.blocked, 2); // Sub and f2
});

test('closest rule wins: a file-level ALLOW overrides a subfolder DENY, but the subfolder stays blocked', () => {
  const p = plan(me, [grant('folder', 'Top', ['DELETE']), grant('folder', 'Sub', ['DELETE'], 'DENY'), grant('file', 'f2', ['DELETE'])]);
  assert.equal(p.blocked, 1); // only Sub itself
});

test('a deny on another action does not block deletion', () => {
  assert.equal(plan(me, [grant('folder', 'Top', ['DELETE']), grant('file', 'f1', ['WRITE'], 'DENY')]).blocked, 0);
});
