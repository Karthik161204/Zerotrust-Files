import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StorageProvider } from './StorageProvider.js';
import { AppError, NotFound } from '../../utils/errors.js';

/**
 * DEVELOPMENT STORAGE ONLY.
 *
 * This is a plain folder on the local disk. It is NOT Cloudflare R2 and offers none of
 * its guarantees. It is never served statically: bytes only leave through the
 * authorization-checked download flow.
 */
export class LocalDevStorageProvider extends StorageProvider {
  constructor(rootDir) {
    super();
    this.root = path.resolve(rootDir);
  }

  get name() {
    return 'local-dev';
  }

  #resolve(key) {
    if (!/^[A-Za-z0-9][A-Za-z0-9/_\-.]*$/.test(key) || key.includes('..')) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key.');
    }
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key.');
    }
    return full;
  }

  async upload(key, body) {
    const full = this.#resolve(key);
    await fsp.mkdir(path.dirname(full), { recursive: true });
    const source = Buffer.isBuffer(body) ? Readable.from(body) : body;
    await pipeline(source, fs.createWriteStream(full, { flags: 'wx' }));
    const { size } = await fsp.stat(full);
    return { size };
  }

  async download(key) {
    const full = this.#resolve(key);
    try {
      const { size } = await fsp.stat(full);
      return { stream: fs.createReadStream(full), size };
    } catch (err) {
      if (err.code === 'ENOENT') throw NotFound('File');
      throw err;
    }
  }

  async delete(key) {
    try {
      await fsp.unlink(this.#resolve(key));
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }

  async exists(key) {
    try {
      await fsp.access(this.#resolve(key));
      return true;
    } catch {
      return false;
    }
  }

  async metadata(key) {
    try {
      const st = await fsp.stat(this.#resolve(key));
      return { size: st.size, lastModified: st.mtime, contentType: null };
    } catch (err) {
      if (err.code === 'ENOENT') throw NotFound('File');
      throw err;
    }
  }
}
