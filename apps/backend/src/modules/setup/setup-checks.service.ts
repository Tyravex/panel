import { Injectable } from '@nestjs/common';
import { access, lstat, readdir, statfs } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';
import Redis from 'ioredis';
import type { SetupChecks, SetupCheck } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { setupDeployment } from './setup-report';

@Injectable()
export class SetupChecksService {
  constructor(private readonly db: PrismaService) {}
  async check(): Promise<SetupChecks> {
    const checks: SetupCheck[] = [];
    try {
      await this.db.$queryRaw`SELECT 1`;
      checks.push({ key: 'database', status: 'passed' });
    } catch {
      checks.push({ key: 'database', status: 'failed' });
    }
    try {
      const applied = await this.db.$queryRaw<
        Array<{
          migration_name: string;
          finished_at: Date | null;
          rolled_back_at: Date | null;
        }>
      >`
        SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`;
      const expected = (
        await readdir(resolve('prisma/migrations'), { withFileTypes: true })
      )
        .filter((file) => file.isDirectory())
        .map((file) => file.name);
      const finished = new Set(
        applied
          .filter((row) => row.finished_at)
          .map((row) => row.migration_name),
      );
      await this.db.panelInstallation.count();
      checks.push({
        key: 'migrations',
        status:
          expected.length > 0 &&
          expected.every((name) => finished.has(name)) &&
          applied.every((row) => row.finished_at || row.rolled_back_at)
            ? 'passed'
            : 'failed',
      });
    } catch {
      checks.push({ key: 'migrations', status: 'failed' });
    }
    let redis: Redis | undefined;
    try {
      if (!process.env.REDIS_URL) throw new Error('REDIS_REQUIRED');
      redis = new Redis(process.env.REDIS_URL, {
        lazyConnect: true,
        connectTimeout: 2000,
        commandTimeout: 2000,
        maxRetriesPerRequest: 0,
        retryStrategy: () => null,
      });
      redis.on('error', () => undefined);
      await redis.connect();
      await redis.ping();
      checks.push({ key: 'redis', status: 'passed' });
    } catch {
      checks.push({ key: 'redis', status: 'failed' });
    } finally {
      redis?.disconnect();
    }
    try {
      const directory = resolve(
        process.env.TYRAVEX_DATA_DIRECTORY ?? 'storage',
      );
      const stat = await lstat(directory);
      if (!stat.isDirectory() || stat.isSymbolicLink())
        throw new Error('INVALID_STORAGE');
      await access(directory, constants.R_OK | constants.W_OK);
      checks.push({ key: 'storage', status: 'passed' });
    } catch {
      checks.push({ key: 'storage', status: 'failed' });
    }
    const publicUrl = new URL(
      process.env.PANEL_PUBLIC_URL ?? 'http://localhost:5173',
    );
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
      publicUrl.hostname,
    );
    checks.push({
      key: 'https',
      status:
        publicUrl.protocol === 'https:'
          ? 'passed'
          : loopback
            ? 'warning'
            : 'failed',
    });
    const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
    checks.push({
      key: 'runtime',
      status:
        nodeMajor > 22 || (nodeMajor === 22 && nodeMinor >= 12)
          ? 'passed'
          : 'failed',
    });
    let freeBytes: number | null = null;
    try {
      const disk = await statfs(
        resolve(process.env.TYRAVEX_DATA_DIRECTORY ?? 'storage'),
        { bigint: true },
      );
      const available = disk.bavail * disk.bsize;
      freeBytes = Number(
        available > BigInt(Number.MAX_SAFE_INTEGER)
          ? BigInt(Number.MAX_SAFE_INTEGER)
          : available,
      );
      checks.push({
        key: 'disk',
        status:
          freeBytes < 256 * 1024 ** 2
            ? 'failed'
            : freeBytes < 1024 ** 3
              ? 'warning'
              : 'passed',
      });
    } catch {
      checks.push({ key: 'disk', status: 'failed' });
    }
    const deployment = setupDeployment();
    return {
      ready: checks.every((check) => check.status !== 'failed'),
      checks,
      deployment,
      report: {
        format: 'tyravex.setup-readiness.v1',
        generatedAt: new Date().toISOString(),
        deployment,
        runtime: {
          nodeMajor,
          platform: process.platform,
          architecture: process.arch,
        },
        storage: { freeBytes },
        checks,
        notes: ['HOST_PORT_CHECKS_USE_INSTALLER', 'NO_SECRETS_INCLUDED'],
      },
    };
  }
}
