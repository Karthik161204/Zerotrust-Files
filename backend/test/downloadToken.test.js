import test from 'node:test';
import assert from 'node:assert/strict';
import { generateToken, hashToken, isWellFormedToken } from '../utils/downloadToken.js';
import { attachmentHeader } from '../utils/http.js';

test('tokens are 256-bit, unique, well-formed; only their hash is meant to be stored', () => {
  const a = generateToken();
  const b = generateToken();
  assert.notEqual(a, b);
  assert.ok(isWellFormedToken(a));
  assert.equal(hashToken(a).length, 64);
  assert.notEqual(hashToken(a), a);
  assert.equal(hashToken(a), hashToken(a));
});

test('malformed tokens are rejected before any database lookup', () => {
  for (const t of ['', 'short', 'a'.repeat(44), 'a'.repeat(42) + '!', undefined, { x: 1 }]) {
    assert.equal(isWellFormedToken(t), false);
  }
});

test('attachmentHeader forces download and encodes unsafe names', () => {
  const h = attachmentHeader('re"port\r\n(1).pdf');
  assert.match(h, /^attachment; filename="/);
  assert.doesNotMatch(h, /[\r\n]/);
  assert.match(attachmentHeader('résumé.pdf'), /filename\*=UTF-8''r%C3%A9sum%C3%A9\.pdf/);
});
