import { Injectable } from '@nestjs/common';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type { EggApplicationListing } from '@shared/types';
import { pinEggSource, TYRAVEX_EGGS_INDEX } from './egg-source';
import { validateApplicationCatalog } from './application-catalog.validator';
import { readLocalApplicationCatalog } from './application-catalog-local';

@Injectable()
export class ApplicationCatalogService {
  private cached?: {
    expiresAt: number;
    value: { commit: string | null; applications: EggApplicationListing[] };
  };
  private pending?: Promise<{
    commit: string | null;
    applications: EggApplicationListing[];
  }>;
  constructor(private readonly remote: RemoteJsonService) {}
  async get() {
    if (this.cached && this.cached.expiresAt > Date.now())
      return structuredClone(this.cached.value);
    if (!this.pending) this.pending = this.load();
    try {
      return structuredClone(await this.pending);
    } finally {
      this.pending = undefined;
    }
  }
  private async load() {
    if (process.env.EGG_APPLICATION_CATALOG_FILE) {
      const value = {
        commit: null,
        applications: validateApplicationCatalog(
          await readLocalApplicationCatalog(
            process.env.EGG_APPLICATION_CATALOG_FILE,
          ),
        ),
      };
      this.cached = { value, expiresAt: Date.now() + 60000 };
      return value;
    }
    const pinned = await pinEggSource(TYRAVEX_EGGS_INDEX, this.remote);
    const raw = await this.remote.getJson(
      pinned.url.replace(/registry\.json$/, 'applications.json'),
    );
    const value = {
      commit: pinned.commit,
      applications: validateApplicationCatalog(raw),
    };
    this.cached = { value, expiresAt: Date.now() + 60000 };
    return value;
  }
}
