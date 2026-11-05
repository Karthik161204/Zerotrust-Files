import { StorageProvider } from './StorageProvider.js';
import { NotImplemented } from '../../utils/errors.js';

/**
 * ============================================================
 *  CLOUDFLARE R2 INTEGRATION POINT
 * ============================================================
 * Implement the five methods below against your real R2 bucket
 * (R2_BUCKET_NAME), then set STORAGE_PROVIDER=r2.
 *
 * Nothing else in the application needs to change: controllers,
 * authorization and the frontend only talk to StorageService.
 *
 * Intentionally NOT implemented and NOT simulated.
 */
export class R2StorageProvider extends StorageProvider {
  get name() {
    return 'r2';
  }
  #todo(method) {
    return NotImplemented(`Cloudflare R2 integration point: ${method}() is not implemented yet.`);
  }
  async upload() { throw this.#todo('upload'); }
  async download() { throw this.#todo('download'); }
  async delete() { throw this.#todo('delete'); }
  async exists() { throw this.#todo('exists'); }
  async metadata() { throw this.#todo('metadata'); }
}
