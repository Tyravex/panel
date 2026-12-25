import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from './serial-prisma-pg';
import type { Pool } from 'pg';
import { DurationHistogram } from '@/infrastructure/observability/duration-histogram';
import { databasePoolConfig, positiveInteger } from './database-pool.config';

class ObservablePrismaPg extends PrismaPg {
  pool?: Pool;

  override async connect() {
    const adapter = await super.connect();
    this.pool = adapter.underlyingDriver();
    return adapter;
  }
}

/** Reuse the injected client: creating one per request would also create a separate database pool. */
@Injectable()
export class PrismaService
  extends PrismaClient<Prisma.PrismaClientOptions, 'query'>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly databaseAdapter: ObservablePrismaPg;
  private readonly queryDurations = new DurationHistogram();
  private readonly slowQueryMs: number;
  private slowQueries = 0;
  private readonly poolConfig: ReturnType<typeof databasePoolConfig>;

  constructor() {
    const config = databasePoolConfig();
    const slowQueryMs = positiveInteger(
      process.env,
      'DATABASE_SLOW_QUERY_MS',
      250,
      1,
      60000,
    );
    const adapter = new ObservablePrismaPg(config);
    super({ adapter, log: [{ emit: 'event', level: 'query' }] });
    this.poolConfig = config;
    this.databaseAdapter = adapter;
    this.slowQueryMs = slowQueryMs;
    this.$on('query', (event) => {
      // Never retain SQL text or parameters, which can contain credentials.
      this.queryDurations.observe(event.duration);
      if (event.duration >= this.slowQueryMs) this.slowQueries++;
    });
  }

  /** Pool waiting time and query duration diagnose different bottlenecks; expose both without SQL data. */
  getPerformanceSnapshot() {
    const pool = this.databaseAdapter.pool;
    return {
      pool: {
        max: this.poolConfig.max,
        connectionTimeoutMs: this.poolConfig.connectionTimeoutMillis,
        idleTimeoutMs: this.poolConfig.idleTimeoutMillis,
        total: pool?.totalCount ?? 0,
        idle: pool?.idleCount ?? 0,
        waiting: pool?.waitingCount ?? 0,
      },
      queries: {
        ...this.queryDurations.snapshot(),
        slow: this.slowQueries,
        slowThresholdMs: this.slowQueryMs,
      },
    };
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
