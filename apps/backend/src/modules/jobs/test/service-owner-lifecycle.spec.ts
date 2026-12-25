import { testMatch } from '@/common/test/matchers';
import repositoryEgg from '../../eggs/test/fixtures/catalog-v1/discord-nodejs.json';
import { adaptRepositoryEgg } from '../../eggs/catalog/egg-repository.adapter';
import type { ServiceProjectFilesService } from '@/modules/services/files/service-project-files.service';
import { encryptServiceEnvironment } from '@/modules/services/configuration/service-environment.crypto';
import { createServiceLifecycleJob } from '../service-lifecycle-job';
import type { PrismaService } from '@/prisma/prisma.service';

describe('Owner service lifecycle', () => {
  const tx = {
    serviceMember: { findUnique: jest.fn() },
    node: { findUnique: jest.fn() },
    servicePortAllocation: { findUnique: jest.fn() },
    nodePortReservation: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn() },
    job: { findFirst: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    $transaction: (run: (db: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const previousKey = process.env.SERVICE_ENVIRONMENT_KEY;
  beforeAll(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
  });
  afterAll(() => {
    if (previousKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = previousKey;
  });
  const files = { blockers: jest.fn() };
  const fixture = () => ({
    id: 'service-1',
    userId: 7,
    nodeId: 'node-1',
    installStatus: 'INSTALLED',
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
    egg: {
      id: 'egg-1',
      key: 'tyravex.discord.nodejs',
      version: '1.1.0',
      manifest: adaptRepositoryEgg(repositoryEgg),
    },
    eggConfiguration: {
      sourceType: 'FILES',
      profileId: null,
      runtimeVersion: '22',
      environmentEncrypted: encryptServiceEnvironment('service-1', {
        DISCORD_TOKEN: 'secret',
      }),
      filesManifest: {
        revision: '12345678-1234-1234-1234-123456789abc',
        files: [{ path: 'package.json', size: 20, sha256: 'a'.repeat(64) }],
      },
      projectRepositoryUrl: null,
      projectRef: null,
      projectCommit: null,
      projectSubdirectory: null,
    },
  });
  beforeEach(() => {
    jest.resetAllMocks();
    tx.serviceMember.findUnique.mockResolvedValue(null);
    tx.service.findUnique.mockResolvedValue(fixture());
    files.blockers.mockResolvedValue([]);
    tx.nodePortReservation.findMany.mockResolvedValue([]);
  });
  it.each(['START', 'STOP', 'RESTART'] as const)(
    'queues %s only for the owner of an installed service',
    async (action) => {
      await createServiceLifecycleJob(
        prisma,
        7,
        'service-1',
        action,
        { ownerId: 7 },
        files as unknown as ServiceProjectFilesService,
      );
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.job.create).toHaveBeenCalledWith({
        data: {
          userId: 7,
          serviceId: 'service-1',
          type: action,
          status: 'PENDING',
          installConfig:
            action === 'STOP'
              ? testMatch.objectContaining({
                  nodeId: 'node-1',
                  _serviceAccess: {
                    actorId: 7,
                    ownerId: 7,
                    required: 'service:power:stop',
                    administrative: false,
                  },
                })
              : (testMatch.objectContaining<unknown>({
                  nodeId: 'node-1',
                  formatVersion: 2,
                  project: testMatch.objectContaining<unknown>({
                    kind: 'files',
                  }) as unknown,
                }) as unknown),
          progress: 0,
        },
      });
    },
  );
  it('blocks only START/RESTART when project files are missing and keeps STOP available', async () => {
    files.blockers.mockResolvedValue(['PROJECT_FILES_REQUIRED']);
    await expect(
      createServiceLifecycleJob(
        prisma,
        7,
        'service-1',
        'START',
        { ownerId: 7 },
        files as unknown as ServiceProjectFilesService,
      ),
    ).rejects.toThrow('PROJECT_FILES_REQUIRED');
    expect(tx.job.create).not.toHaveBeenCalled();
    await createServiceLifecycleJob(prisma, 7, 'service-1', 'STOP', {
      ownerId: 7,
    });
    expect(tx.job.create).toHaveBeenCalled();
  });
  it('rechecks ownership under lock and rejects foreign or transferred services', async () => {
    tx.service.findUnique.mockResolvedValue({
      userId: 99,
      nodeId: 'node-1',
      installStatus: 'INSTALLED',
    });
    await expect(
      createServiceLifecycleJob(prisma, 7, 'service-1', 'STOP', { ownerId: 7 }),
    ).rejects.toThrow('Service not found');
    expect(tx.job.create).not.toHaveBeenCalled();
  });
  it('queues Kill as a forced STOP without requiring startup files and refuses unsupported Agents', async () => {
    await expect(
      createServiceLifecycleJob(prisma, 7, 'service-1', 'KILL', { ownerId: 7 }),
    ).rejects.toThrow('AGENT_KILL_UNAVAILABLE');
    expect(tx.job.create).not.toHaveBeenCalled();
    await createServiceLifecycleJob(
      prisma,
      7,
      'service-1',
      'KILL',
      { ownerId: 7 },
      undefined,
      () => true,
    );
    expect(tx.job.create).toHaveBeenCalledWith({
      data: {
        userId: 7,
        serviceId: 'service-1',
        type: 'STOP',
        status: 'PENDING',
        installConfig: testMatch.objectContaining({
          nodeId: 'node-1',
          force: true,
          _serviceAccess: {
            actorId: 7,
            ownerId: 7,
            required: 'service:power:stop',
            administrative: false,
          },
        }),
        progress: 0,
      },
    });
    expect(files.blockers).not.toHaveBeenCalled();
  });
  it('rejects uninstalled services and duplicate active operations', async () => {
    tx.service.findUnique.mockResolvedValueOnce({
      userId: 7,
      nodeId: 'node-1',
      installStatus: 'DRAFT',
    });
    await expect(
      createServiceLifecycleJob(prisma, 7, 'service-1', 'START', {
        ownerId: 7,
      }),
    ).rejects.toThrow('installed');
    tx.job.findFirst.mockResolvedValue({ id: 'active' });
    await expect(
      createServiceLifecycleJob(prisma, 7, 'service-1', 'RESTART', {
        ownerId: 7,
      }),
    ).rejects.toThrow('already active');
    expect(tx.job.create).not.toHaveBeenCalled();
  });
});
