import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

export interface SessionSnapshot {
  userId: number | null;
  version: number;
  active: boolean;
}
interface RecoveryConfig extends InternalAxiosRequestConfig {
  sessionSnapshot?: SessionSnapshot;
  sessionGeneration?: number;
  sessionRetried?: boolean;
  skipSessionRecovery?: boolean;
}
interface Lifecycle {
  snapshot: () => SessionSnapshot;
  expired: () => void;
}

/** Recover once, sharing a refresh across requests from the same account session. */
export function installSessionRecovery(
  client: AxiosInstance,
  lifecycle: Lifecycle,
) {
  let generation = 0;
  let pending: { key: string; promise: Promise<void> } | null = null;
  // Requests from a previous login must not refresh, replay or expire the newly active account session.
  const current = (snapshot: SessionSnapshot) => {
    const next = lifecycle.snapshot();
    return (
      snapshot.version === next.version &&
      snapshot.userId === next.userId &&
      next.active
    );
  };
  const requests = client.interceptors.request.use((config: RecoveryConfig) => {
    config.sessionSnapshot ??= lifecycle.snapshot();
    config.sessionGeneration ??= generation;
    return config;
  });
  const responses = client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (
        !axios.isAxiosError(error) ||
        error.response?.status !== 401 ||
        !error.config
      )
        throw error;
      const config = error.config as RecoveryConfig;
      const snapshot = config.sessionSnapshot;
      const endpoint = new URL(
        config.url ?? "",
        config.baseURL ?? "http://localhost",
      );
      if (
        endpoint.origin !==
        new URL(client.defaults.baseURL ?? "http://localhost").origin
      )
        throw error;
      const path = endpoint.pathname;
      if (
        config.skipSessionRecovery ||
        /^\/auth\/(?!me$|activity$)/.test(path) ||
        !snapshot?.active ||
        !current(snapshot)
      )
        throw error;
      if (config.sessionRetried) {
        lifecycle.expired();
        throw error;
      }
      config.sessionRetried = true;
      // Late 401 responses can reuse an already completed refresh instead of rotating cookies a second time.
      if ((config.sessionGeneration ?? 0) === generation) {
        const key = `${snapshot.userId}:${snapshot.version}`;
        if (!pending || pending.key !== key) {
          const promise = client
            .post("/auth/refresh", undefined, {
              skipSessionRecovery: true,
              timeout: 15000,
            } as AxiosRequestConfig & { skipSessionRecovery: boolean })
            .then(() => {
              if (current(snapshot)) generation += 1;
            });
          const entry = { key, promise };
          pending = entry;
          void promise
            .finally(() => {
              if (pending === entry) pending = null;
            })
            .catch(() => {});
        }
        try {
          await pending.promise;
        } catch (refreshError) {
          if (
            current(snapshot) &&
            axios.isAxiosError(refreshError) &&
            [401, 403].includes(refreshError.response?.status ?? 0)
          )
            lifecycle.expired();
          throw refreshError;
        }
      }
      // The user may have logged out or switched accounts while the shared refresh was in flight.
      if (!current(snapshot)) throw error;
      return client.request(config);
    },
  );
  return () => {
    client.interceptors.request.eject(requests);
    client.interceptors.response.eject(responses);
  };
}
