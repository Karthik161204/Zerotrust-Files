import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../utils/rateLimiter.js';

const clock = (start = 1_000_000) => { let t = start; return { now: () => t, tick: (ms) => { t += ms; } }; };

test('allows up to max per window, then blocks with a retry time', () => {
  const c = clock();
  const rl = createRateLimiter({ windowMs: 60_000, max: 3, now: c.now });
  assert.deepEqual([1, 2, 3].map(() => rl.check('a').allowed), [true, true, true]);
  const blocked = rl.check('a');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);
  c.tick(20_000);
  assert.equal(rl.check('a').retryAfterSeconds, 40);
});

test('the window resets after it elapses', () => {
  const c = clock();
  const rl = createRateLimiter({ windowMs: 1000, max: 1, now: c.now });
  assert.equal(rl.check('a').allowed, true);
  assert.equal(rl.check('a').allowed, false);
  c.tick(1000);
  assert.equal(rl.check('a').allowed, true);
});

test('keys are independent', () => {
  const rl = createRateLimiter({ windowMs: 1000, max: 1, now: clock().now });
  assert.equal(rl.check('alice').allowed, true);
  assert.equal(rl.check('bob').allowed, true);
  assert.equal(rl.check('alice').allowed, false);
});

test('memory stays bounded and expired keys are swept', () => {
  const c = clock();
  const rl = createRateLimiter({ windowMs: 1000, max: 5, maxKeys: 100, now: c.now });
  for (let i = 0; i < 1000; i++) rl.check(`k${i}`);
  assert.ok(rl.size() <= 100);
  c.tick(5000);
  rl.check('fresh');
  assert.equal(rl.size(), 1);
});
