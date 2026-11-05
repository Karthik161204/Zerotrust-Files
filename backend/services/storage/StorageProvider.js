import { NotImplemented } from '../../utils/errors.js';

/**
 * StorageProvider: the ONLY contract the rest of the app knows about for file bytes.
 * Nothing here knows about users, permissions, or HTTP. Authorization happens BEFORE
 * any of these methods are called.
 */
export class StorageProvider {
  get name() {
    return 'abstract';
  }
  // body: Buffer | Readable. Returns { size }.
  async upload(_key, _body, _options = {}) {
    throw NotImplemented(`${this.name}: upload() not implemented`);
  }
  // Returns { stream, size }.
  async download(_key) {
    throw NotImplemented(`${this.name}: download() not implemented`);
  }
  async delete(_key) {
    throw NotImplemented(`${this.name}: delete() not implemented`);
  }
  async exists(_key) {
    throw NotImplemented(`${this.name}: exists() not implemented`);
  }
  // Returns { size, lastModified, contentType|null }.
  async metadata(_key) {
    throw NotImplemented(`${this.name}: metadata() not implemented`);
  }
}
