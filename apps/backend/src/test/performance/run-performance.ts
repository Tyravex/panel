import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { PrismaService } from '@/prisma/prisma.service';
import { PerformanceMetricsService } from '@/infrastructure/observability/performance-metrics.service';
import { positiveInteger } from '@/prisma/database-pool.config';
import { createPerformanceHarness } from './performance-harness';
import { createPerformanceFixtures } from './performance-fixtures';
import type { LoadConfig, runLoad } from './load-generator';

type LoadReport = Awaited<ReturnType<typeof runLoad>>;

function load(config: LoadConfig): Promise<LoadReport> {
  return new Promise((resolveResult, reject) => {
    const child = spawn(process.execPath, [join(__dirname, 'load-client.js')], {
      stdio: ['pipe', 'pipe', 'inherit'],
      windowsHide: true,
    });
    let output = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Load client timed out.'));
    }, config.durationMs + 30000);
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
      if (output.length > 1000000) {
        child.kill();
        reject(new Error('Load report is too large.'));
      }
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error('Load client failed.'));
        return;
      }
      try {
        resolveResult(JSON.parse(output) as LoadReport);
      } catch {
        reject(new Error('Invalid load report.'));
      }
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(JSON.stringify(config));
  });
}

async function main() {
  const durationMs =
    positiveInteger(process.env, 'PERFORMANCE_STAGE_SECONDS', 30, 5, 120) *
    1000;
  const thinkMs = positiveInteger(
    process.env,
    'PERFORMANCE_THINK_MS',
    2000,
    100,
    30000,
  );
  const app = await createPerformanceHarness();
  try {
    const address = app.getHttpServer().address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}/`;
    const prisma = app.get(PrismaService);
    const metrics = app.get(PerformanceMetricsService);
    const users = await createPerformanceFixtures(prisma, baseUrl);
    // These checks use real JWT/session/ownership validation before generating load.
    if ((await fetch(new URL('/admin/performance', baseUrl))).status !== 401)
      throw new Error('Unauthenticated diagnostics were not rejected.');
    const forbidden = await fetch(new URL('/admin/performance', baseUrl), {
      headers: { Cookie: users[0].cookie },
    });
    await forbidden.arrayBuffer();
    if (forbidden.status !== 403)
      throw new Error('Reader unexpectedly accessed diagnostics.');
    const otherService = await fetch(
      new URL(`/services/${users[1].serviceId}`, baseUrl),
      { headers: { Cookie: users[0].cookie } },
    );
    await otherService.arrayBuffer();
    if (otherService.status !== 404)
      throw new Error('Cross-user service access was not rejected.');
    await prisma.$executeRawUnsafe('ANALYZE');
    console.log('Warming up the isolated API.');
    await load({ baseUrl, users, concurrency: 10, durationMs: 5000, thinkMs });
    const stages = [];
    for (const concurrency of [10, 50, 100, 200]) {
      console.log(
        `Measuring ${concurrency} active users for ${durationMs / 1000}s.`,
      );
      const before = {
        http: metrics.snapshot(),
        database: prisma.getPerformanceSnapshot(),
        cpu: process.cpuUsage(),
      };
      const peak = { poolTotal: 0, poolWaiting: 0, rssBytes: 0 };
      const sample = () => {
        const pool = prisma.getPerformanceSnapshot().pool;
        peak.poolTotal = Math.max(peak.poolTotal, pool.total);
        peak.poolWaiting = Math.max(peak.poolWaiting, pool.waiting);
        peak.rssBytes = Math.max(peak.rssBytes, process.memoryUsage().rss);
      };
      sample();
      const sampler = setInterval(sample, 100);
      let result: LoadReport;
      try {
        result = await load({
          baseUrl,
          users,
          concurrency,
          durationMs,
          thinkMs,
        });
      } finally {
        clearInterval(sampler);
        sample();
      }
      const after = {
        http: metrics.snapshot(),
        database: prisma.getPerformanceSnapshot(),
      };
      const cpu = process.cpuUsage(before.cpu);
      const stage = {
        ...result,
        peak,
        backendCpuMicroseconds: cpu,
        backendCpuPercentOfOneCore:
          (cpu.user + cpu.system) / (result.durationMs * 10),
        databaseQueries:
          after.database.queries.count - before.database.queries.count,
        databaseQueryTotalMs:
          after.database.queries.totalMs - before.database.queries.totalMs,
        before,
        after,
      };
      stages.push(stage);
      console.log(
        JSON.stringify({
          users: concurrency,
          requests: stage.count,
          p95Ms: Math.round(stage.p95Ms),
          errors: stage.errors,
          poolWaitingPeak: peak.poolWaiting,
          passed: stage.thresholds.passed,
        }),
      );
    }
    const report = {
      createdAt: new Date().toISOString(),
      scope: 'isolated_authenticated_api_and_postgresql',
      fixtures: {
        users: 200,
        services: 1000,
        notifications: 40000,
        bcryptCost: 10,
      },
      limitations: [
        'No agents, games, workspace commands, uploads, support workflow or background workers.',
        'Short sequential stages are not a soak test.',
        'Database, API and load client share the host; the load client uses a separate process.',
        'Server histogram percentiles are bucket upper bounds and cumulative since startup.',
      ],
      stages,
    };
    const directory = resolve(process.cwd(), '../../local-data/performance');
    await mkdir(directory, { recursive: true });
    const path = join(
      directory,
      `performance-${new Date().toISOString().replaceAll(':', '-')}.json`,
    );
    await writeFile(path, JSON.stringify(report, null, 2), 'utf8');
    console.log(`Performance report: ${path}`);
    if (stages.some((stage) => !stage.thresholds.passed)) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error(
    'Isolated performance validation failed. No credentials are printed.',
  );
  process.exitCode = 1;
});
