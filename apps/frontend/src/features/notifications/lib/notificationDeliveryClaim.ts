/** Coordinate transient toasts/sounds across tabs without storing message content or secrets.
 * Web Locks serialize claims across tabs. The storage fallback is best effort on older browsers. */
export async function claimNotificationDelivery(
  owner: string,
  id: number,
  revision: number,
) {
  if (document.visibilityState !== "visible") return false;
  const claim = () => {
    const key = `tyravex:notification-delivery:${owner}`;
    try {
      const now = Date.now();
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      const entries: [string, number][] = Array.isArray(raw)
        ? raw
            .filter(
              (item): item is [string, number] =>
                Array.isArray(item) &&
                typeof item[0] === "string" &&
                typeof item[1] === "number" &&
                now - item[1] < 300000,
            )
            .slice(-99)
        : [];
      const identity = `${id}:${revision}`;
      if (entries.some(([value]) => value === identity)) return false;
      localStorage.setItem(key, JSON.stringify([...entries, [identity, now]]));
      return true;
    } catch {
      return document.visibilityState === "visible";
    }
  };
  return navigator.locks?.request
    ? navigator.locks.request(`tyravex:notification-delivery:${owner}`, claim)
    : claim();
}
