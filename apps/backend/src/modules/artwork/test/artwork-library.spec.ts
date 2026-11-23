import { ArtworkService } from '../artwork.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ArtworkStore } from '../artwork.store';

describe('Artwork library repository declarations', () => {
  it('returns missing Egg and profile targets without exposing provenance or importing files', async () => {
    const empty = { findMany: jest.fn().mockResolvedValue([]) };
    const prisma = {
      artworkAsset: empty,
      artworkChoice: empty,
      serviceCategory: empty,
      service: empty,
      egg: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'egg',
            name: 'Minecraft',
            key: 'minecraft',
            version: '1.0.0',
            repositoryId: 'official',
            repository: { name: 'Official' },
            provenance: { commit: 'abc', privateField: 'hidden' },
            manifest: {
              artwork: { banner: {} },
              catalog: {
                profiles: [
                  { id: 'plain', name: 'Plain' },
                  { id: 'custom', name: 'Custom', artwork: { icon: {} } },
                ],
              },
            },
          },
          {
            id: 'no-source',
            name: 'Local',
            key: 'local',
            version: '1.0.0',
            repositoryId: 'local',
            repository: { name: 'Local' },
            provenance: null,
            manifest: {},
          },
        ]),
      },
    };
    const store = {} as ArtworkStore;
    const service = new ArtworkService(
      prisma as unknown as PrismaService,
      store,
    );
    const result = await service.library();
    expect(result.eggs[0].artwork).toEqual({
      canImport: true,
      targetKeys: [
        '["official","minecraft","1.0.0"]',
        '["official","minecraft","1.0.0","custom"]',
      ],
    });
    expect(result.eggs[0]).not.toHaveProperty('provenance');
    expect(result.eggs[1].artwork).toEqual({
      canImport: false,
      targetKeys: [],
    });
  });
});
