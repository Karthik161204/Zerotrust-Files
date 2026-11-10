import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeUploadName, optionalId, requireId, validateName } from '../utils/validation.js';

test('requireId accepts ObjectIds and rejects objects/garbage (query-injection guard)', () => {
  assert.equal(requireId('65f1a2b3c4d5e6f708192a3b'), '65f1a2b3c4d5e6f708192a3b');
  assert.throws(() => requireId({ $ne: 'x' }), /Invalid/);
  assert.throws(() => requireId('abc'), /Invalid/);
  assert.throws(() => requireId(undefined), /Invalid/);
});

test('optionalId treats root markers as null', () => {
  for (const v of [undefined, null, '', 'null', 'root']) assert.equal(optionalId(v), null);
  assert.throws(() => optionalId('nope'));
});

test('validateName trims, normalizes and blocks traversal / unsafe characters', () => {
  assert.equal(validateName('  report.pdf '), 'report.pdf');
  for (const bad of ['', '   ', '..', '.', 'a/b', 'a\\b', 'a\u0000b', 'x'.repeat(121), 'a<b', 5, null]) {
    assert.throws(() => validateName(bad), undefined, String(bad));
  }
  assert.equal(validateName('x'.repeat(255), 'File name', 255).length, 255);
});

test('decodeUploadName recovers UTF-8 from latin1 and strips paths', () => {
  const mangled = Buffer.from('résumé.pdf', 'utf8').toString('latin1');
  assert.equal(decodeUploadName(mangled), 'résumé.pdf');
  assert.equal(decodeUploadName('C:\\temp\\evil/../a.txt'), 'a.txt');
  assert.equal(decodeUploadName('plain.txt'), 'plain.txt');
});

import { optionalText, parseDate, validateEmail } from '../utils/validation.js';

test('validateEmail normalizes and rejects junk (including query-injection objects)', () => {
  assert.equal(validateEmail('  Alice@Example.COM '), 'alice@example.com');
  for (const bad of ['', 'nope', 'a@b', 'a b@c.io', undefined, { $ne: 1 }]) assert.throws(() => validateEmail(bad));
});

test('optionalText and parseDate reject non-strings and bad dates', () => {
  assert.equal(optionalText(' hi ', 'Description'), 'hi');
  assert.equal(optionalText(undefined, 'Description'), '');
  assert.throws(() => optionalText({ $ne: 'x' }, 'Description'));
  assert.throws(() => optionalText('x'.repeat(301), 'Description'));
  assert.equal(parseDate(undefined, 'from'), undefined);
  assert.ok(parseDate('2026-10-04', 'from') instanceof Date);
  assert.throws(() => parseDate('not-a-date', 'from'));
  assert.throws(() => parseDate({ a: 1 }, 'from'));
});
