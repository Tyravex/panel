import { testMatch } from '@/common/test/matchers';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ProjectFilesStore } from '../files/project-files.store';
import { ServiceProjectFilesService } from '../files/service-project-files.service';

describe('Project file mutations', () => {
  const revision = new Date('2026-11-16T10:00:00Z');
  const tx = {
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn(), update: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    job: { count: jest.fn() },
    serviceEggConfiguration: { upsert: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const prisma = {
    $transaction: (run: (db: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const store = { prune: jest.fn(), put: jest.fn() };
  const files = new ServiceProjectFilesService(
    prisma,
    store as unknown as ProjectFilesStore,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    tx.service.findUnique.mockResolvedValue({
      userId: 7,
      installStatus: 'DRAFT',
      updatedAt: revision,
      eggConfiguration: { sourceType: 'FILES', filesManifest: null },
    });
    tx.job.count.mockResolvedValue(0);
  });
  it('accepts later uploads on an installed environment without queuing or starting it', async () => {
    tx.service.findUnique.mockResolvedValue({
      userId: 7,
      installStatus: 'INSTALLED',
      updatedAt: revision,
      eggConfiguration: { sourceType: 'FILES', filesManifest: null },
    });
    store.put.mockResolvedValue('a'.repeat(64));
    const read = jest.spyOn(files, 'get').mockResolvedValue({
      updatedAt: revision.toISOString(),
      sourceType: 'FILES',
      editable: true,
      files: [],
      blockers: [],
    });
    try {
      await files.change(
        7,
        'service-1',
        'index.js',
        revision.toISOString(),
        Buffer.from('source'),
      );
      expect(tx.serviceEggConfiguration.upsert).toHaveBeenCalledWith(
        testMatch.objectContaining({
          update: {
            filesManifest: testMatch.objectContaining({
              files: [testMatch.objectContaining({ path: 'index.js' })],
            }),
          },
        }),
      );
      expect(tx.service.update).toHaveBeenCalledWith({
        where: { id: 'service-1' },
        data: { updatedAt: testMatch.any(Date) },
      });
    } finally {
      read.mockRestore();
    }
  });
  it('checks ownership under lock before writing any file content', async () => {
    await expect(
      files.change(
        99,
        'service-1',
        'index.js',
        revision.toISOString(),
        Buffer.from('private'),
      ),
    ).rejects.toThrow('not found');
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(store.put).not.toHaveBeenCalled();
  });
  it('blocks edits during installation and rejects stale browser revisions', async () => {
    tx.job.count.mockResolvedValue(1);
    await expect(
      files.change(
        7,
        'service-1',
        'index.js',
        revision.toISOString(),
        Buffer.from('private'),
      ),
    ).rejects.toThrow('active');
    tx.job.count.mockResolvedValue(0);
    await expect(
      files.change(
        7,
        'service-1',
        'index.js',
        '2026-11-15T00:00:00Z',
        Buffer.from('private'),
      ),
    ).rejects.toThrow('changed');
    expect(store.put).not.toHaveBeenCalled();
  });
  it('does not let a file upload silently replace a saved Git source', async () => {
    tx.service.findUnique.mockResolvedValue({
      userId: 7,
      installStatus: 'DRAFT',
      updatedAt: revision,
      eggConfiguration: { sourceType: 'GIT' },
    });
    await expect(
      files.change(
        7,
        'service-1',
        'index.js',
        revision.toISOString(),
        Buffer.from('private'),
      ),
    ).rejects.toThrow('files source');
    expect(store.put).not.toHaveBeenCalled();
  });
});
