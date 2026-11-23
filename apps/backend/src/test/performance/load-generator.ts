import { performance } from 'node:perf_hooks';

export interface LoadUser {
  cookie: string;
  serviceId: string;
}
export interface LoadConfig {
  baseUrl: string;
  users: LoadUser[];
  concurrency: number;
  durationMs: number;
  thinkMs: number;
}

export function validateLoadConfig(config: LoadConfig): void {
  const url = new URL(config.baseUrl);
  if (
    url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' ||
    !url.port ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Load tests accept only an explicit loopback HTTP port.');
  if (
    !Number.isInteger(config.concurrency) ||
    config.concurrency < 1 ||
    config.concurrency > 200 ||
    config.users.length < config.concurrency
  )
    throw new Error(
      'Load concurrency must be between 1 and 200 with a separate account per user.',
    );
  if (
    !Number.isInteger(config.durationMs) ||
    config.durationMs < 1000 ||
    config.durationMs > 300000 ||
    !Number.isInteger(config.thinkMs) ||
    config.thinkMs < 100 ||
    config.thinkMs > 30000
  )
    throw new Error('Invalid load duration or think time.');
  if (
    config.users.some(
      (user) =>
        !/^access_token=[a-zA-Z0-9_.-]+$/.test(user.cookie) ||
        !/^[a-zA-Z0-9_-]+$/.test(user.serviceId),
    )
  )
    throw new Error(
      'Load tests require authenticated fixture users and valid service IDs.',
    );
  if (
    new Set(config.users.map((user) => user.cookie)).size !==
    config.users.length
  )
    throw new Error('Load tests require a separate account per user.');
}

export function summarizeDurations(durations: number[]) {
  const sorted = [...durations].sort((a, b) => a - b);
  const percentile = (q: number) =>
    sorted.length ? sorted[Math.ceil(sorted.length * q) - 1] : 0;
  return {
    count: sorted.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    maxMs: sorted.at(-1) ?? 0,
  };
}

export async function runLoad(config: LoadConfig) {
  validateLoadConfig(config);
  const durations: number[] = [];
  const routes = new Map<string, { durations: number[]; errors: number }>();
  const statusCounts: Record<string, number> = {};
  const started = performance.now();
  const deadline = started + config.durationMs;
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  let errors = 0;
  let capped = false;
  await Promise.all(
    config.users.slice(0, config.concurrency).map(async (user, index) => {
      // Stagger users to avoid measuring only a synchronized initial burst.
      await wait((index / config.concurrency) * config.thinkMs);
      const paths = [
        { route: 'GET /services', path: '/services' },
        { route: 'GET /services/:id', path: `/services/${user.serviceId}` },
        { route: 'GET /notifications', path: '/notifications' },
        {
          route: 'GET /notifications/history',
          path: '/notifications/history?limit=25',
        },
        { route: 'GET /auth/me', path: '/auth/me' },
      ];
      let iteration = index % paths.length;
      while (performance.now() < deadline && !capped) {
        const target = paths[iteration++ % paths.length];
        const route = routes.get(target.route) ?? { durations: [], errors: 0 };
        routes.set(target.route, route);
        const began = performance.now();
        let status = 0;
        try {
          const response = await fetch(new URL(target.path, config.baseUrl), {
            headers: { Cookie: user.cookie },
            signal: AbortSignal.timeout(10000),
            redirect: 'error',
          });
          status = response.status;
          // Include response transfer and JSON parsing in client-visible latency.
          const body: unknown = await response.json();
          if (status !== 200 || body === null)
            throw new Error('Unexpected response');
        } catch {
          errors++;
          route.errors++;
        }
        statusCounts[String(status)] = (statusCounts[String(status)] ?? 0) + 1;
        const elapsed = performance.now() - began;
        durations.push(elapsed);
        route.durations.push(elapsed);
        if (durations.length >= 100000) capped = true;
        const remaining = deadline - performance.now();
        if (remaining > 0)
          await wait(
            Math.min(remaining, config.thinkMs * (0.9 + (index % 21) / 100)),
          );
      }
    }),
  );
  const durationMs = performance.now() - started;
  const summary = summarizeDurations(durations);
  const errorRate = summary.count ? errors / summary.count : 1;
  return {
    users: config.concurrency,
    durationMs,
    thinkMs: config.thinkMs,
    ...summary,
    errors,
    errorRate,
    requestsPerSecond: summary.count / (durationMs / 1000),
    statusCounts,
    sampleLimitReached: capped,
    thresholds: {
      p95Ms: 500,
      errorRate: 0.01,
      passed:
        !capped && summary.count > 0 && summary.p95Ms < 500 && errorRate < 0.01,
    },
    routes: [...routes].map(([route, values]) => ({
      route,
      ...summarizeDurations(values.durations),
      errors: values.errors,
    })),
  };
}
