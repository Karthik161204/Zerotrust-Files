import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { LocalDevStorageProvider } from './storage/LocalDevStorageProvider.js';
import { R2StorageProvider } from './storage/R2StorageProvider.js';

function createProvider() {
  switch (config.storage.provider) {
    case 'local-dev':
      return new LocalDevStorageProvider(config.storage.localDir);
    case 'r2':
      return new R2StorageProvider();
    default:
      throw new Error(`Unknown STORAGE_PROVIDER "${config.storage.provider}" (use "local-dev" or "r2").`);
  }
}

/**
 * Thin facade over the active StorageProvider.
 * Keys are random and never derived from user-supplied file names.
 * This layer performs NO authorization: callers must authorize first.
 */
class StorageService {
  #provider = null;

  get provider() {
    return (this.#provider ??= createProvider());
  }

  get providerName() {
    return this.provider.name;
  }

  newKey() {
    return `objects/${crypto.randomUUID()}`;
  }

  async uploadFile(body, options) {
    const key = this.newKey();
    const { size } = await this.provider.upload(key, body, options);
    return { key, size, provider: this.providerName };
  }

  downloadFile(key) { return this.provider.download(key); }
  deleteFile(key) { return this.provider.delete(key); }
  fileExists(key) { return this.provider.exists(key); }
  getFile(key) { return this.provider.metadata(key); } // file listing comes from MongoDB metadata, not the bucket
}

export const storageService = new StorageService();
