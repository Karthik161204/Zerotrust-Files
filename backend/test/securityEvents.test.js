import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvents, classify, detectBursts } from '../utils/securityEvents.js';

const t = (min) => new Date(Date.UTC(2026, 9, 4, 10, min));
const denied = (id, who, min, reason = 'NO_MATCHING_GRANT') => ({
  _id: id, result: 'DENIED', reason, actorEmail: who, resourceName: 'research.pdf', action: 'DOWNLOAD', createdAt: t(min),
});

test('classify maps reasons to the spec event types and ignores non-denials', () => {
  assert.equal(classify(denied(1, 'bob@example.com', 0)).type, 'UNAUTHORIZED_ACCESS');
  assert.equal(classify(denied(2, 'bob@example.com', 0, 'DOWNLOAD_EXPIRED')).type, 'EXPIRED_DOWNLOAD');
  assert.equal(classify(denied(3, 'bob@example.com', 0, 'INVALID_DOWNLOAD_TOKEN')).type, 'INVALID_REQUEST');
  assert.equal(classify(denied(4, 'bob@example.com', 0, 'NOT_ADMIN')).type, 'UNAUTHORIZED_ADMIN');
  assert.equal(classify(denied(5, 'bob@example.com', 0, 'SOMETHING_NEW')).type, 'UNAUTHORIZED_ACCESS');
  assert.equal(classify({ result: 'SUCCESS', createdAt: t(0) }), null);
});

test('three denials within the window by one user make one burst event', () => {
  const entries = [denied(1, 'bob@example.com', 0), denied(2, 'bob@example.com', 5), denied(3, 'bob@example.com', 9)];
  const bursts = detectBursts(entries);
  assert.equal(bursts.length, 1);
  assert.equal(bursts[0].type, 'MULTIPLE_DENIED');
  assert.equal(bursts[0].count, 3);
  assert.equal(bursts[0].actorEmail, 'bob@example.com');
});

test('spread-out denials, two denials, or different users do not trigger a burst', () => {
  assert.equal(detectBursts([denied(1, 'bob@example.com', 0), denied(2, 'bob@example.com', 20), denied(3, 'bob@example.com', 40)]).length, 0);
  assert.equal(detectBursts([denied(1, 'bob@example.com', 0), denied(2, 'bob@example.com', 1)]).length, 0);
  assert.equal(detectBursts([denied(1, 'a@x.io', 0), denied(2, 'b@x.io', 1), denied(3, 'c@x.io', 2)]).length, 0);
});

test('a long run is reported in non-overlapping bursts', () => {
  const entries = Array.from({ length: 6 }, (_, i) => denied(i, 'bob@example.com', i)); // 6 denials in 6 minutes
  const bursts = detectBursts(entries);
  assert.equal(bursts.length, 1);
  assert.equal(bursts[0].count, 6);
});

test('buildEvents returns individual events plus bursts, newest first', () => {
  const entries = [denied(1, 'bob@example.com', 0), denied(2, 'bob@example.com', 1), denied(3, 'bob@example.com', 2)];
  const events = buildEvents(entries);
  assert.equal(events.length, 4);
  for (let i = 1; i < events.length; i++) assert.ok(new Date(events[i - 1].at) >= new Date(events[i].at));
});
