import { testMatch } from '@/common/test/matchers';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import { ArtworkService } from '../artwork.service';
import type { ArtworkStore } from '../artwork.store';
describe('safe artwork library removal', () => {
  function setup() {
    const tx = {
      artworkAsset: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'asset', name: 'Discord banner' }),
        delete: jest.fn(),
      },
      artworkChoice: {
        count: jest.fn().mockResolvedValue(0),
        delete: jest.fn().mockResolvedValue({
          name: 'Banner',
          targetKind: 'EGG_SOURCE',
          targetKey: 'source',
        }),
      },
      adminAuditLog: { create: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    return {
      tx,
      service: new ArtworkService(
        prisma as unknown as PrismaService,
        {} as ArtworkStore,
      ),
    };
  }
  it('blocks removing any referenced banner or icon, including hidden assignments', async () => {
    const { tx, service } = setup();
    tx.artworkChoice.count.mockResolvedValue(1);
    await expect(service.removeAsset('asset', 7)).rejects.toThrow(
      'ARTWORK_ASSET_IN_USE',
    );
    expect(tx.artworkAsset.delete).not.toHaveBeenCalled();
    expect(tx.artworkChoice.count).toHaveBeenCalledWith({
      where: { OR: [{ bannerAssetId: 'asset' }, { iconAssetId: 'asset' }] },
    });
  });
  it('removes an unused library entry and records the actor', async () => {
    const { tx, service } = setup();
    await expect(service.removeAsset('asset', 7)).resolves.toEqual({
      removed: true,
    });
    expect(tx.artworkAsset.delete).toHaveBeenCalledWith({
      where: { id: 'asset' },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 7,
        action: 'ARTWORK_ASSET_REMOVED',
        targetType: 'ARTWORK_ASSET',
        targetId: 'asset',
        metadata: { name: 'Discord banner' },
      },
    });
  });
  it('handles a concurrent new reference rejected by the database foreign key', async () => {
    const { tx, service } = setup();
    tx.artworkAsset.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('referenced', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );
    await expect(service.removeAsset('asset', 7)).rejects.toThrow(
      'ARTWORK_ASSET_IN_USE',
    );
  });
  it('does not report a missing image as successfully removed', async () => {
    const { tx, service } = setup();
    tx.artworkAsset.findUnique.mockResolvedValue(null);
    await expect(service.removeAsset('missing', 7)).rejects.toThrow(
      'ARTWORK_ASSET_NOT_FOUND',
    );
    expect(tx.artworkAsset.delete).not.toHaveBeenCalled();
  });
  it('removes a repository assignment with audit while retaining library assets', async () => {
    const { tx, service } = setup();
    await expect(service.removeChoice('source', 7)).resolves.toEqual({
      removed: true,
    });
    expect(tx.artworkChoice.delete).toHaveBeenCalledWith({
      where: { id: 'source' },
    });
    expect(tx.artworkAsset.delete).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: testMatch.objectContaining({
        actorId: 7,
        action: 'ARTWORK_CHOICE_REMOVED',
        targetId: 'source',
        metadata: {
          name: 'Banner',
          targetKind: 'EGG_SOURCE',
          targetKey: 'source',
        },
      }),
    });
  });
  it('reports a missing or concurrently removed assignment without auditing success', async () => {
    const { tx, service } = setup();
    tx.artworkChoice.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(service.removeChoice('missing', 7)).rejects.toThrow(
      'ARTWORK_CHOICE_NOT_FOUND',
    );
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
});
