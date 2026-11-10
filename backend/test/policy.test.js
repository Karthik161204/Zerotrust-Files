import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePolicy } from '../utils/policy.js';

const ids = { alice: 'u-alice', bob: 'u-bob', charlie: 'u-charlie', gResearch: 'g-research', gStudents: 'g-students' };
const folder = (id) => ({ type: 'folder', id, ownerId: ids.charlie });
const file = (id) => ({ type: 'file', id, ownerId: ids.charlie });
const grant = (resourceType, resourceId, subjectType, subjectId, actions, effect = 'ALLOW') => ({
  resourceType, resourceId, subjectType, subjectId, actions, effect,
});

const researchPdfChain = [file('research.pdf'), folder('Research')];
const dbmsChain = [file('dbms.pdf'), folder('College')];
const grants = [
  grant('folder', 'Research', 'group', ids.gResearch, ['READ']),
  grant('folder', 'College', 'group', ids.gStudents, ['READ']),
];

test('Alice (Research group) can READ a file in Research via inherited folder grant', () => {
  const d = evaluatePolicy({ userId: ids.alice, groupIds: [ids.gResearch], chain: researchPdfChain, grants, action: 'READ' });
  assert.equal(d.allowed, true);
  assert.equal(d.reason, 'GRANTED');
  assert.equal(d.inherited, true);
  assert.equal(d.via, 'group');
});

test('Alice cannot WRITE in Research (READ-only grant)', () => {
  const d = evaluatePolicy({ userId: ids.alice, groupIds: [ids.gResearch], chain: researchPdfChain, grants, action: 'WRITE' });
  assert.equal(d.allowed, false);
  assert.equal(d.reason, 'NO_MATCHING_GRANT');
});

test('Bob (Students) is denied a Research file by default (Scenario 3)', () => {
  const d = evaluatePolicy({ userId: ids.bob, groupIds: [ids.gStudents], chain: researchPdfChain, grants, action: 'READ' });
  assert.equal(d.allowed, false);
  assert.equal(d.reason, 'NO_MATCHING_GRANT');
});

test('Bob can READ College files (Scenario 2)', () => {
  const d = evaluatePolicy({ userId: ids.bob, groupIds: [ids.gStudents], chain: dbmsChain, grants, action: 'READ' });
  assert.equal(d.allowed, true);
});

test('file-level DENY beats an inherited folder ALLOW', () => {
  const g = [...grants, grant('file', 'dbms.pdf', 'user', ids.bob, ['READ'], 'DENY')];
  const d = evaluatePolicy({ userId: ids.bob, groupIds: [ids.gStudents], chain: dbmsChain, grants: g, action: 'READ' });
  assert.equal(d.allowed, false);
  assert.equal(d.reason, 'EXPLICIT_DENY');
  assert.equal(d.level, 0);
});

test('closest level wins: file ALLOW overrides folder DENY', () => {
  const g = [
    grant('folder', 'Research', 'user', ids.bob, ['READ'], 'DENY'),
    grant('file', 'research.pdf', 'user', ids.bob, ['READ'], 'ALLOW'),
  ];
  const d = evaluatePolicy({ userId: ids.bob, groupIds: [], chain: researchPdfChain, grants: g, action: 'READ' });
  assert.equal(d.allowed, true);
  assert.equal(d.level, 0);
});

test('at the same level, DENY beats ALLOW', () => {
  const g = [
    grant('file', 'research.pdf', 'group', ids.gResearch, ['READ'], 'ALLOW'),
    grant('file', 'research.pdf', 'user', ids.alice, ['READ'], 'DENY'),
  ];
  const d = evaluatePolicy({ userId: ids.alice, groupIds: [ids.gResearch], chain: researchPdfChain, grants: g, action: 'READ' });
  assert.equal(d.allowed, false);
});

test('owner is allowed without any grant', () => {
  const d = evaluatePolicy({ userId: ids.charlie, groupIds: [], chain: researchPdfChain, grants: [], action: 'DELETE' });
  assert.equal(d.allowed, true);
  assert.equal(d.reason, 'OWNER');
});

test('DENY on one action does not block others', () => {
  const g = [...grants, grant('file', 'research.pdf', 'user', ids.alice, ['DELETE'], 'DENY')];
  const d = evaluatePolicy({ userId: ids.alice, groupIds: [ids.gResearch], chain: researchPdfChain, grants: g, action: 'READ' });
  assert.equal(d.allowed, true);
});

test('unknown action is rejected', () => {
  assert.throws(() => evaluatePolicy({ userId: ids.alice, chain: researchPdfChain, grants, action: 'EXECUTE' }));
});
