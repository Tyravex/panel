import type { PrismaService } from '@/prisma/prisma.service';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import {
  collectNodeAlerts,
  recordAlertObservation,
} from '../system-alert-incidents';

describe('Shared administrative alert incident state', () => {
  const config = { ...DEFAULT_CONFIGURATION.alerts, enabled: true };
  const observation = {
    event: 'diskLow' as const,
    resourceId: 'panel',
    resourceName: 'Panel',
    unhealthy: true,
  };
  const opened = new Date('2026-12-18T12:00:00Z');
  const state = new Map<string, Record<string, unknown>>();
  const jobs: unknown[] = [];
  let tail = Promise.resolve();
  let incidentSequence = 0;
  const tx = {
    $queryRaw: jest.fn(),
    systemAlertIncident: {
      findUnique: jest.fn(({ where }: { where: { sourceKey: string } }) =>
        Promise.resolve(state.get(where.sourceKey) ?? null),
      ),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = { ...data, id: `incident-${++incidentSequence}` };
        state.set(String(data.sourceKey), row);
        return Promise.resolve(row);
      }),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const previous = [...state.values()].find(
            (row) => row.id === where.id,
          )!;
          const row = { ...previous, ...data };
          state.delete(String(previous.sourceKey));
          state.set(String(row.sourceKey), row);
          return Promise.resolve(row);
        },
      ),
      findMany: jest.fn().mockResolvedValue([]),
    },
    notification: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    systemTask: {
      create: jest.fn(({ data }: { data: unknown }) => {
        jobs.push(data);
        return Promise.resolve(data);
      }),
    },
  };
  const transaction = jest.fn(
    async (run: (value: typeof tx) => Promise<unknown>) => {
      const previous = tail;
      let release!: () => void;
      tail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await run(tx);
      } finally {
        release();
      }
    },
  );
  const findNodes = jest.fn();
  const prisma = {
    $transaction: transaction,
    node: { findMany: findNodes },
    systemAlertIncident: tx.systemAlertIncident,
  } as unknown as PrismaService;
  beforeEach(() => {
    state.clear();
    jobs.length = 0;
    jest.clearAllMocks();
    tail = Promise.resolve();
    incidentSequence = 0;
    tx.systemAlertIncident.findMany.mockResolvedValue([]);
  });
  it('creates one durable OPEN across concurrent collectors, counts observations without spamming, and repeats only after cooldown', async () => {
    await Promise.all([
      recordAlertObservation(prisma, observation, config, opened),
      recordAlertObservation(prisma, observation, config, opened),
    ]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      dedupeKey: 'system-incident:incident-1:1',
      payload: {
        transition: 'OPEN',
        severity: 'warning',
        occurrenceCount: 1,
        sourceKey: 'diskLow:panel',
      },
    });
    expect(state.get('diskLow:panel')?.occurrenceCount).toBe(2);
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(opened.getTime() + 59 * 60_000),
    );
    expect(jobs).toHaveLength(1);
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(opened.getTime() + 60 * 60_000),
    );
    expect(jobs).toHaveLength(2);
    expect(jobs[1]).toMatchObject({
      payload: { transition: 'REPEAT', occurrenceCount: 4, revision: 2 },
    });
  });
  it('never sends recovery without an initial incident and does not change state when monitoring is disabled', async () => {
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      config,
      opened,
    );
    expect(jobs).toHaveLength(0);
    await recordAlertObservation(prisma, observation, config, opened);
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      { ...config, enabled: false },
      new Date(opened.getTime() + 60_000),
    );
    expect(state.get('diskLow:panel')?.active).toBe(true);
    expect(jobs).toHaveLength(1);
  });
  it('emits one correlated recovery and resolves earlier notifications, then opens a new episode', async () => {
    await recordAlertObservation(prisma, observation, config, opened);
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      config,
      new Date(opened.getTime() + 60_000),
    );
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      config,
      new Date(opened.getTime() + 120_000),
    );
    expect(jobs).toHaveLength(2);
    expect(jobs[1]).toMatchObject({
      payload: {
        transition: 'RECOVERED',
        severity: 'success',
        incidentId: 'incident-1',
        revision: 2,
      },
    });
    expect(tx.notification.updateMany).toHaveBeenCalledWith({
      where: {
        audience: 'ADMIN',
        dedupeKey: { startsWith: 'system:incident-1:' },
        resolvedAt: null,
      },
      data: { resolvedAt: expect.any(Date) as unknown },
    });
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(opened.getTime() + 180_000),
    );
    expect(jobs[2]).toMatchObject({
      payload: {
        transition: 'OPEN',
        occurrenceCount: 1,
        revision: 1,
        incidentId: 'incident-2',
      },
    });
    expect(state.get('history:incident-1')).toMatchObject({
      active: false,
    });
    expect(state.get('history:incident-1')?.recoveredAt).toBeInstanceOf(Date);
  });
  it('closes a confirmed incident without sending recovery when that option is disabled', async () => {
    await recordAlertObservation(prisma, observation, config, opened);
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      { ...config, notifyRecovery: false },
      new Date(opened.getTime() + 60_000),
    );
    expect(state.get('diskLow:panel')?.active).toBe(false);
    expect(jobs).toHaveLength(1);
    expect(tx.notification.updateMany).toHaveBeenCalledTimes(1);
  });
  it('requests only expired OFFLINE nodes or known incidents that can recover and skips maintenance', async () => {
    tx.systemAlertIncident.findMany.mockResolvedValue([
      { resourceId: 'known-node' },
    ]);
    findNodes.mockResolvedValue([
      {
        id: 'maintenance',
        name: 'Maintenance',
        status: 'MAINTENANCE',
        updatedAt: opened,
      },
    ] as never);
    await collectNodeAlerts(prisma, config);
    expect(findNodes).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            {
              status: 'OFFLINE',
              updatedAt: { lte: expect.any(Date) as unknown },
            },
            { status: 'ONLINE', id: { in: ['known-node'] } },
          ],
        },
      }),
    );
    expect(transaction).not.toHaveBeenCalled();
  });
});
