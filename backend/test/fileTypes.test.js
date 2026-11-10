import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectUpload } from '../utils/fileTypes.js';

const pdf = Buffer.from('%PDF-1.4\n...');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

test('accepts a real PDF and returns the canonical MIME type', () => {
  const r = inspectUpload({ filename: 'a.PDF', mimetype: 'application/pdf', buffer: pdf });
  assert.deepEqual(r, { extension: 'pdf', mimeType: 'application/pdf' });
});

test('accepts octet-stream / empty declared type when contents match', () => {
  assert.equal(inspectUpload({ filename: 'a.png', mimetype: 'application/octet-stream', buffer: png }).mimeType, 'image/png');
  assert.equal(inspectUpload({ filename: 'a.png', mimetype: '', buffer: png }).extension, 'png');
});

test('rejects extensions outside the allow-list (html, svg, exe, none, prototype keys)', () => {
  for (const filename of ['x.html', 'x.svg', 'x.exe', 'x.js', 'noext', 'x.constructor', '.pdf']) {
    assert.throws(() => inspectUpload({ filename, mimetype: 'text/plain', buffer: pdf }), /not allowed/i, filename);
  }
});

test('rejects content that does not match the extension (disguised file)', () => {
  assert.throws(() => inspectUpload({ filename: 'a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('<html>') }), /contents/);
  assert.throws(() => inspectUpload({ filename: 'a.txt', mimetype: 'text/plain', buffer: Buffer.from([0x41, 0x00, 0x42]) }), /contents/);
});

test('rejects a declared MIME type that contradicts the extension', () => {
  assert.throws(() => inspectUpload({ filename: 'a.pdf', mimetype: 'text/html', buffer: pdf }), /does not match/);
});

test('rejects empty files', () => {
  assert.throws(() => inspectUpload({ filename: 'a.txt', mimetype: 'text/plain', buffer: Buffer.alloc(0) }), /empty/);
});
