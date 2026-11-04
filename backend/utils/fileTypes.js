import { BadRequest, UnsupportedType } from './errors.js';

const sig = (...bytes) => (buf) => buf.length >= bytes.length && bytes.every((b, i) => buf[i] === b);
const looksLikeText = (buf) => !buf.subarray(0, 8192).includes(0);
const zipContainer = sig(0x50, 0x4b, 0x03, 0x04);

// Allow-list only. No html/svg/js/exe: anything that could execute in a browser is excluded.
// `mime` is the canonical type we store and serve; the client-declared type is never trusted.
export const FILE_TYPES = {
  pdf: { mime: 'application/pdf', accepts: ['application/pdf'], check: sig(0x25, 0x50, 0x44, 0x46) },
  png: { mime: 'image/png', accepts: ['image/png'], check: sig(0x89, 0x50, 0x4e, 0x47) },
  jpg: { mime: 'image/jpeg', accepts: ['image/jpeg'], check: sig(0xff, 0xd8, 0xff) },
  jpeg: { mime: 'image/jpeg', accepts: ['image/jpeg'], check: sig(0xff, 0xd8, 0xff) },
  gif: { mime: 'image/gif', accepts: ['image/gif'], check: sig(0x47, 0x49, 0x46, 0x38) },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    accepts: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    check: zipContainer,
  },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    accepts: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    check: zipContainer,
  },
  pptx: {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    accepts: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    check: zipContainer,
  },
  txt: { mime: 'text/plain', accepts: ['text/plain'], check: looksLikeText },
  md: { mime: 'text/markdown', accepts: ['text/markdown', 'text/x-markdown', 'text/plain'], check: looksLikeText },
  csv: { mime: 'text/csv', accepts: ['text/csv', 'application/vnd.ms-excel', 'text/plain'], check: looksLikeText },
  json: { mime: 'application/json', accepts: ['application/json', 'text/plain'], check: looksLikeText },
};

export const ALLOWED_EXTENSIONS = Object.keys(FILE_TYPES);

export function extensionOf(filename) {
  const i = filename.lastIndexOf('.');
  return i > 0 && i < filename.length - 1 ? filename.slice(i + 1).toLowerCase() : '';
}

/** Validates extension, declared MIME type and magic bytes. Returns the canonical type to store. */
export function inspectUpload({ filename, mimetype, buffer }) {
  if (!buffer || buffer.length === 0) throw BadRequest('The uploaded file is empty.');

  const extension = extensionOf(filename);
  if (!extension || !Object.hasOwn(FILE_TYPES, extension)) {
    throw UnsupportedType(`Files of type ".${extension || '(none)'}" are not allowed. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}.`);
  }
  const type = FILE_TYPES[extension];

  const declared = String(mimetype || '').toLowerCase().split(';')[0].trim();
  if (declared && declared !== 'application/octet-stream' && !type.accepts.includes(declared)) {
    throw UnsupportedType('The file type does not match its extension.');
  }
  if (!type.check(buffer)) throw UnsupportedType('The file contents do not match its extension.');

  return { extension, mimeType: type.mime };
}
