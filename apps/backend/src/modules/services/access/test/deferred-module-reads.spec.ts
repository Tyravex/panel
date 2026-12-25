import { asyncFixture } from '@/common/test/async-fixture';
import type { PrismaService } from '@/prisma/prisma.service';
import { ServiceProjectFilesService } from '../../files/service-project-files.service';
import { ServiceEnvironmentService } from '../../configuration/service-environment.service';
import { ServiceSftpService } from '../../sftp/service-sftp.service';
import { ServiceAccessService } from '../service-access.service';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('Module getters revalidate grants after deferred reads', () => {
  let permissions: string[];
  let ownerId: number;
  let activeAdmin: boolean;
  let db: {
    service: {
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findFirst: jest.Mock;
    };
    serviceMember: { findUnique: jest.Mock };
    user: { findFirst: jest.Mock };
    job: { count: jest.Mock; findFirst: jest.Mock };
    serviceScheduleRun: { count: jest.Mock };
    $queryRaw: jest.Mock;
  };
  const originalSftp = process.env.SERVICE_SFTP_ENDPOINTS;
  beforeEach(() => {
    permissions = ['service:view'];
    ownerId = 1;
    activeAdmin = true;
    db = {
      service: {
        findUnique: jest
          .fn()
          .mockImplementation(asyncFixture(() => ({ userId: ownerId }))),
        findUniqueOrThrow: jest.fn().mockImplementation(
          asyncFixture(() => ({
            userId: ownerId,
            nodeId: 'node',
          })),
        ),
        findFirst: jest.fn().mockResolvedValue({
          id: 'service',
          userId: 1,
          updatedAt: new Date(),
          installStatus: 'INSTALLED',
          egg: { manifest: { formatVersion: 1, variables: [] } },
          eggConfiguration: { sourceType: 'FILES', filesManifest: null },
        }),
      },
      serviceMember: {
        findUnique: jest.fn().mockImplementation(
          asyncFixture(() => ({
            permissions: [...permissions],
            user: { isActive: true },
          })),
        ),
      },
      user: {
        findFirst: jest
          .fn()
          .mockImplementation(
            asyncFixture(() => (activeAdmin ? { id: 7 } : null)),
          ),
      },
      job: {
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      serviceScheduleRun: { count: jest.fn().mockResolvedValue(0) },
      $queryRaw: jest.fn(),
    };
    process.env.SERVICE_SFTP_ENDPOINTS = JSON.stringify({
      node: {
        enabled: true,
        host: 'sftp.example.test',
        port: 2022,
        hostKeyFingerprint: 'SHA256:' + 'a'.repeat(43),
      },
    });
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => {
    if (originalSftp === undefined) delete process.env.SERVICE_SFTP_ENDPOINTS;
    else process.env.SERVICE_SFTP_ENDPOINTS = originalSftp;
  });
  const sftp = () => {
    const prisma = db as unknown as PrismaService;
    const service = new ServiceSftpService(
      prisma,
      new ServiceAccessService(prisma),
      {} as never,
      {
        getNodeCapabilities: () => ['service.sftp.v1'],
      } as never,
    );
    jest.spyOn(service, 'available').mockResolvedValue(true);
    return service;
  };
  const row = (userId = 7) => ({
    id: `credential-${userId}`,
    label: 'Client',
    userId,
    serviceId: 'service',
    secretHash: 'private-hash',
    writable: true,
    secrets: true,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60000),
    revokedAt: null,
    lastUsedAt: null,
  });
  it('rejects project metadata when file read access is revoked during blocker inspection', async () => {
    permissions.push('service:files:read');
    const pause = deferred<string[]>();
    const service = new ServiceProjectFilesService(
      db as unknown as PrismaService,
      {} as never,
    );
    jest.spyOn(service, 'blockers').mockReturnValue(pause.promise);
    const pending = service.get(7, 'service');
    await flush();
    permissions = ['service:view'];
    pause.resolve([]);
    await expect(pending).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('returns current read-only project flags after write access is revoked', async () => {
    permissions.push('service:files:read', 'service:files:write');
    const pause = deferred<string[]>();
    const service = new ServiceProjectFilesService(
      db as unknown as PrismaService,
      {} as never,
    );
    jest.spyOn(service, 'blockers').mockReturnValue(pause.promise);
    const pending = service.get(7, 'service');
    await flush();
    permissions = ['service:view', 'service:files:read'];
    pause.resolve([]);
    expect(await pending).toMatchObject({ editable: false, files: [] });
  });
  it('rejects environment metadata if its view grant is revoked during schedule inspection', async () => {
    permissions.push('service:environment:view');
    const pause = deferred<number>();
    db.serviceScheduleRun.count.mockReturnValue(pause.promise);
    const pending = new ServiceEnvironmentService(
      db as unknown as PrismaService,
    ).ownedMetadata(7, 'service');
    await flush();
    permissions = ['service:view'];
    pause.resolve(0);
    await expect(pending).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('uses current environment manage and secret file rights for its public flags', async () => {
    permissions.push(
      'service:environment:view',
      'service:environment:manage',
      'service:files:read',
      'service:files:secrets',
    );
    const pause = deferred<number>();
    db.serviceScheduleRun.count.mockReturnValue(pause.promise);
    const pending = new ServiceEnvironmentService(
      db as unknown as PrismaService,
    ).ownedMetadata(7, 'service');
    await flush();
    permissions = ['service:view', 'service:environment:view'];
    pause.resolve(0);
    expect(await pending).toMatchObject({
      editable: false,
      sourceFileReadable: false,
      variables: [],
    });
  });
  it('rejects SFTP metadata after connect access is revoked while reading credentials', async () => {
    permissions.push('service:sftp:connect');
    const pause = deferred<ReturnType<typeof row>[]>();
    db.$queryRaw.mockReturnValue(pause.promise);
    const pending = sftp().read(7, 'service');
    await flush();
    permissions = ['service:view'];
    pause.resolve([row()]);
    await expect(pending).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('redacts the SFTP endpoint and write/secret flags from current grants', async () => {
    permissions.push(
      'service:sftp:connect',
      'service:sftp:write',
      'service:files:secrets',
      'service:network:view',
    );
    const pause = deferred<ReturnType<typeof row>[]>();
    db.$queryRaw.mockReturnValue(pause.promise);
    const pending = sftp().read(7, 'service');
    await flush();
    permissions = ['service:view', 'service:sftp:connect'];
    pause.resolve([row()]);
    const result = await pending;
    expect(result).toMatchObject({
      enabled: true,
      host: null,
      port: null,
      canWrite: false,
      canSecrets: false,
    });
    expect(JSON.stringify(result)).not.toMatch(/sftp\.example|private-hash/);
  });
  it('does not return another user credential after ownership changes during the read', async () => {
    ownerId = 7;
    permissions.push('service:sftp:connect', 'service:network:view');
    const pause = deferred<ReturnType<typeof row>[]>();
    db.$queryRaw.mockReturnValue(pause.promise);
    const pending = sftp().read(7, 'service');
    await flush();
    ownerId = 1;
    pause.resolve([row(), row(9)]);
    const result = await pending;
    expect(result.credentials.map((credential) => credential.id)).toEqual([
      'credential-7',
    ]);
    expect(result.host).toBe('sftp.example.test');
    expect(result.port).toBe(2022);
  });
  it.each(['project', 'sftp'])(
    'rechecks global admin permission after deferred %s metadata',
    async (module) => {
      const pause = deferred<string[]>();
      let pending: Promise<unknown>;
      if (module === 'project') {
        const service = new ServiceProjectFilesService(
          db as unknown as PrismaService,
          {} as never,
        );
        jest.spyOn(service, 'blockers').mockReturnValue(pause.promise);
        pending = service.get(7, 'service', true);
      } else {
        db.$queryRaw.mockReturnValue(pause.promise);
        pending = sftp().read(7, 'service', true);
      }
      await flush();
      activeAdmin = false;
      pause.resolve([]);
      await expect(pending).rejects.toThrow('SERVICE_ACTOR_ACCESS_REVOKED');
    },
  );
  it('preserves the write controller global permission when projecting a completed project mutation', async () => {
    db.user.findFirst.mockImplementation(
      asyncFixture(({ where }: { where: { AND?: unknown } }) =>
        (
          where.AND as
            | {
                roles: {
                  some: { role: { permissions: { some: { name: string } } } };
                };
              }[]
            | undefined
        )?.every(
          (entry: {
            roles: {
              some: { role: { permissions: { some: { name: string } } } };
            };
          }) =>
            entry.roles.some.role.permissions.some.name ===
            'service:manage:any',
        )
          ? { id: 7 }
          : null,
      ),
    );
    const service = new ServiceProjectFilesService(
      db as unknown as PrismaService,
      {} as never,
    );
    jest.spyOn(service, 'blockers').mockResolvedValue([]);
    await expect(service.get(7, 'service', true)).rejects.toThrow(
      'SERVICE_ACTOR_ACCESS_REVOKED',
    );
    await expect(
      service.get(7, 'service', true, 'service:manage:any'),
    ).resolves.toMatchObject({ editable: true });
  });
});
