import { useEffect, useState } from "react";

/** Expire resource readings without reading the clock during React rendering. */
export function useRuntimeFreshness(
  updatedAt: number | undefined,
  maxAge = 30000,
) {
  const timestamp = updatedAt ?? 0;
  const [expired, setExpired] = useState(() =>
    timestamp && Date.now() - timestamp >= maxAge ? timestamp : 0,
  );
  useEffect(() => {
    if (!timestamp) return;
    const timer = window.setTimeout(
      () => setExpired(timestamp),
      Math.max(0, timestamp + maxAge - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [timestamp, maxAge]);
  return timestamp > 0 && expired !== timestamp;
}
