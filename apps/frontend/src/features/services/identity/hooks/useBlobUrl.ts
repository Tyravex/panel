import { useCallback, useSyncExternalStore } from "react";
const resources = new WeakMap<Blob, { url: string; references: number }>();
const empty = () => "";
/** Allocate object URLs only for mounted observers and revoke after the last one leaves. */
export function useBlobUrl(blob: Blob | undefined) {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!blob) return () => {};
      let resource = resources.get(blob);
      if (!resource) {
        resource = { url: URL.createObjectURL(blob), references: 0 };
        resources.set(blob, resource);
      }
      resource.references++;
      notify();
      return () => {
        if (--resource.references === 0) {
          URL.revokeObjectURL(resource.url);
          resources.delete(blob);
        }
      };
    },
    [blob],
  );
  const snapshot = useCallback(
    () => (blob ? (resources.get(blob)?.url ?? "") : ""),
    [blob],
  );
  return useSyncExternalStore(subscribe, snapshot, empty);
}
