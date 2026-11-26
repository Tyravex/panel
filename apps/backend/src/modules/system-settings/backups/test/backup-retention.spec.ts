import { DEFAULT_CONFIGURATION } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { PanelBackupStore } from '../panel-backup.store';
import { applyBackupRetention, backupSource } from '../backup-retention';

describe('Independent panel backup retention', () => {
  const config = {
    ...DEFAULT_CONFIGURATION.backups,
    manualRetentionCount: 2,
    retentionCount: 1,
  };
  const row = (id: string, automatic = false, deleted = false) => ({
    id,
    payload: automatic ? { source: 'automatic' } : {},
    dedupeKey: automatic ? 'panel-backup:2026-11-26' : null,
    result: { bytes: 100, sha256: id, deleted },
  });
  it('recognizes legacy scheduled copies and defaults unclassified copies to manual', () => {
    expect(backupSource({ dedupeKey: 'panel-backup:2026-11-25' })).toBe(
      'automatic',
    );
    expect(backupSource({ payload: { source: 'automatic' } })).toBe(
      'automatic',
    );
    expect(backupSource({})).toBe('manual');
  });
  it.each(['manual', 'automatic'] as const)(
    'only removes excess %s copies after a successful copy of that type',
    async (source) => {
      const rows = [
        row('m1'),
        row('a1', true),
        row('m2'),
        row('old-deleted', false, true),
        row('a2', true),
        row('m3'),
      ];
      const prisma = {
        systemTask: {
          findMany: jest.fn().mockResolvedValue(rows),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const store = { remove: jest.fn().mockResolvedValue(undefined) };
      await applyBackupRetention(
        prisma as unknown as PrismaService,
        store as unknown as PanelBackupStore,
        config,
        source,
      );
      expect(store.remove.mock.calls).toEqual([
        [source === 'manual' ? 'm3' : 'a2'],
      ]);
      expect(prisma.systemTask.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            result: expect.objectContaining({
              deleted: true,
              bytes: 100,
            }) as unknown,
          },
        }),
      );
    },
  );
  it('does not mark a copy deleted when removing its file fails', async () => {
    const prisma = {
      systemTask: {
        findMany: jest.fn().mockResolvedValue([row('1'), row('2'), row('3')]),
        update: jest.fn(),
      },
    };
    const store = {
      remove: jest.fn().mockRejectedValue(new Error('permission denied')),
    };
    await expect(
      applyBackupRetention(
        prisma as unknown as PrismaService,
        store as unknown as PanelBackupStore,
        config,
        'manual',
      ),
    ).rejects.toThrow('permission denied');
    expect(prisma.systemTask.update).not.toHaveBeenCalled();
  });
  it('continues past a page of removed copies to find older live archives', async () => {
    const prisma = {
      systemTask: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce(
            Array.from({ length: 100 }, (_, i) => row(String(i), false, true)),
          )
          .mockResolvedValueOnce([row('live1'), row('live2'), row('live3')]),
        update: jest.fn(),
      },
    };
    const store = { remove: jest.fn().mockResolvedValue(undefined) };
    await applyBackupRetention(
      prisma as unknown as PrismaService,
      store as unknown as PanelBackupStore,
      config,
      'manual',
    );
    expect(prisma.systemTask.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ cursor: { id: '99' }, skip: 1 }),
    );
    expect(store.remove).toHaveBeenCalledWith('live3');
  });
});
