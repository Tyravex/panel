import { api } from '@/shared/api/client';
import type { EggApplicationListing } from '@shared/types';

export const applicationCatalogApi = {
  async get(signal?: AbortSignal): Promise<{ commit: string | null; applications: EggApplicationListing[] }> {
    return (await api.get('/eggs/applications', { signal })).data;
  },
};
