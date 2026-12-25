import { useMemo, useSyncExternalStore } from "react";

class ObjectUrlStore {
  private url: string | null = null;
  constructor(private readonly file: Blob | null) {}
  snapshot = () => this.url;
  subscribe = (changed: () => void) => {
    if (this.file) this.url = URL.createObjectURL(this.file);
    changed();
    return () => {
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = null;
    };
  };
}

/** Own the browser resource for exactly the lifetime of the committed preview. */
export function useObjectUrl(file: Blob | null): string | null {
  const store = useMemo(() => new ObjectUrlStore(file), [file]);
  return useSyncExternalStore(store.subscribe, store.snapshot, () => null);
}
