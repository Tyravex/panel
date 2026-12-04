import type { MinecraftServerIcon } from '@shared/types';

/** Artwork never holds up telemetry; caller keys contain the current owner/session. */
export class CardIconCache {
  private readonly entries = new Map<
    string,
    {
      serviceId: string;
      icon: MinecraftServerIcon | null;
      until: number;
      pending?: Promise<void>;
    }
  >();
  invalidate(serviceId?: string) {
    for (const [key, value] of this.entries)
      if (!serviceId || value.serviceId === serviceId) this.entries.delete(key);
  }
  isRefreshing(key: string) {
    return !!this.entries.get(key)?.pending;
  }
  read(
    key: string,
    serviceId: string,
    load: () => Promise<MinecraftServerIcon | null>,
  ): MinecraftServerIcon | null {
    let entry = this.entries.get(key);
    if (!entry) {
      if (this.entries.size >= 256)
        this.entries.delete(this.entries.keys().next().value!);
      entry = { serviceId, icon: null, until: 0 };
      this.entries.set(key, entry);
    }
    if (!entry.pending && entry.until <= Date.now()) {
      const current = entry;
      current.pending = Promise.resolve()
        .then(load)
        .then(
          (icon) => {
            if (this.entries.get(key) === current) {
              current.icon = icon;
              current.until = Date.now() + 60_000;
            }
          },
          () => {
            current.until = Date.now() + 10_000;
          },
        )
        .finally(() => {
          current.pending = undefined;
        });
    }
    return entry.icon;
  }
}
