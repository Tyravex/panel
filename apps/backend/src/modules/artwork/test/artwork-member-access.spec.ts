import type { PrismaService } from '@/prisma/prisma.service';
import { ArtworkService } from '../artwork.service';

describe('Granular artwork and asset delivery', () => {
  let permissions: string[];
  const row = {
    id: 'service',
    categoryId: 'bots',
    artworkChoiceId: null,
    egg: null,
    eggConfiguration: null,
  };
  const db = {
    service: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    serviceMember: { findUnique: jest.fn() },
    artworkChoice: { findMany: jest.fn() },
    artworkAsset: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
  };
  const store = { read: jest.fn() };
  const service = new ArtworkService(
    db as unknown as PrismaService,
    store as never,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    permissions = ['service:view', 'service:appearance:view'];
    db.service.findUnique.mockResolvedValue({ userId: 1 });
    db.serviceMember.findUnique.mockImplementation(() =>
      Promise.resolve({
        permissions: [...permissions],
        user: { isActive: true },
      }),
    );
    db.service.findFirst.mockResolvedValue(row);
    db.service.findMany.mockResolvedValue([row]);
    db.service.count.mockResolvedValue(1);
    db.artworkChoice.findMany.mockResolvedValue([
      {
        id: 'choice',
        targetKind: 'SERVICE',
        targetKey: 'service',
        iconAssetId: 'asset',
        bannerAssetId: null,
        isEnabled: true,
        isDefault: true,
        sortOrder: 0,
      },
    ]);
    db.artworkAsset.findUnique.mockResolvedValue({
      id: 'asset',
      sha256: 'hash',
    });
    db.user.findFirst.mockResolvedValue({ id: 2 });
    store.read.mockResolvedValue(Buffer.from('image'));
  });
  it('rejects a basic-only image reader before returning eligible artwork', async () => {
    permissions = ['service:view'];
    await expect(service.forService('service', 2)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(db.artworkChoice.findMany).not.toHaveBeenCalled();
  });
  it('does not deliver choices after the appearance grant was revoked while reading them', async () => {
    db.artworkChoice.findMany.mockImplementation(() => {
      permissions = ['service:view'];
      return Promise.resolve([]);
    });
    await expect(service.forService('service', 2)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
  });
  it('scopes both aggregate reads to active appearance memberships without per-service ACL queries', async () => {
    expect(await service.forUser(2)).toHaveProperty('service');
    const queries = db.service.findMany.mock.calls.map(
      ([query]) => query as { where: unknown },
    );
    expect(JSON.stringify(queries)).toContain('service:appearance:view');
    expect(db.service.findMany).toHaveBeenCalledTimes(2);
    expect(db.serviceMember.findUnique).not.toHaveBeenCalled();
  });
  it('rechecks access after asynchronous asset IO and withholds bytes after revocation', async () => {
    store.read.mockImplementation(() => {
      db.service.count.mockResolvedValue(0);
      return Promise.resolve(Buffer.from('image'));
    });
    await expect(service.image('asset', 2, false)).rejects.toThrow();
    expect(store.read).toHaveBeenCalledTimes(1);
    expect(db.service.count).toHaveBeenCalledTimes(1);
    const [query] = db.service.count.mock.calls[0] as [{ where: unknown }];
    expect(JSON.stringify(query.where)).toContain('service:appearance:view');
  });
  it('redacts assignment identities from every user artwork result but preserves administrative reads', async () => {
    const egg = {
      repositoryId: 'private-repository',
      key: 'minecraft.java.paper',
      version: '99.7.2',
    };
    const targetKey = JSON.stringify([egg.repositoryId, egg.key, egg.version]);
    const choice = {
      id: 'choice',
      name: 'Banner',
      targetKind: 'EGG_SOURCE',
      targetKey,
      iconAssetId: 'asset',
      bannerAssetId: null,
      isEnabled: true,
      isDefault: true,
      sortOrder: 0,
      version: 1,
    };
    db.service.findFirst.mockResolvedValue({ ...row, egg });
    db.service.findMany.mockResolvedValue([{ ...row, egg }]);
    db.artworkChoice.findMany.mockResolvedValue([choice]);
    const single = await service.forService('service', 2);
    const all = await service.forUser(2);
    for (const result of [single, all.service]) {
      expect(result.choices[0].targetKey).toBe('');
      expect(result.effective?.targetKey).toBe('');
      expect(result.defaultChoice?.targetKey).toBe('');
      expect(result.effective?.iconAssetId).toBe('asset');
      expect(JSON.stringify(result)).not.toMatch(
        /private-repository|minecraft\.java\.paper|99\.7\.2/,
      );
    }
    const administrative = await service.forService('service', 2, true);
    expect(administrative.choices[0].targetKey).toBe(targetKey);
    expect(administrative.effective?.targetKey).toBe(targetKey);
    expect(administrative.defaultChoice?.targetKey).toBe(targetKey);
  });
});
