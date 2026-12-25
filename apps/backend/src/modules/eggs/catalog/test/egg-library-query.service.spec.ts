import { testMatch } from '@/common/test/matchers';
import { EggLibraryQueryService } from '../egg-library-query.service';
import type { PrismaService } from '@/prisma/prisma.service';

describe('Egg library family pagination', () => {
  let db: ReturnType<typeof createDbFixture>;
  function createDbFixture() {
    return {
      $transaction: jest.fn(),
      egg: {
        groupBy: jest
          .fn<Promise<unknown>, [{ where: { AND: unknown[] } }]>()
          .mockResolvedValue([
            { repositoryId: 'repo', key: 'tyravex.discord.nodejs' },
          ]),
        findMany: jest
          .fn<
            Promise<unknown>,
            [{ include: { tagAssignments: { where: unknown } } }]
          >()
          .mockResolvedValue([row('1.1.0', 1), row('1.2.0', 2)]),
      },
    };
  }
  let library: EggLibraryQueryService;
  const row = (version: string, services: number, repositoryId = 'repo') => ({
    id: `${repositoryId}-${version}`,
    key: 'tyravex.discord.nodejs',
    name: 'Discord',
    version,
    repositoryId,
    manifest: { category: 'discord_bot' },
    repository: {
      id: repositoryId,
      name: 'Official',
      latestVersions: { 'tyravex.discord.nodejs': '1.2.0' },
    },
    tagAssignments: [],
    _count: { services },
  });
  beforeEach(() => {
    db = createDbFixture();
    db.$transaction = jest.fn((fn: (transaction: typeof db) => unknown) =>
      fn(db),
    );
    library = new EggLibraryQueryService(db as unknown as PrismaService);
  });
  it('shows one entry with the highest local version and aggregates assigned services', async () => {
    const result = await library.list(42, {});
    expect(result.pagination.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: 'repo-1.2.0',
      version: '1.2.0',
      latestVersion: null,
      serviceCount: 3,
      versionCount: 2,
    });
  });
  it('only offers an update when a newer definition is not already local', async () => {
    db.egg.findMany.mockResolvedValue([row('1.1.0', 1)]);
    expect((await library.list(42, {})).items[0].latestVersion).toBe('1.2.0');
  });
  it('keeps matching identities from different repositories separate', async () => {
    db.egg.groupBy.mockResolvedValue([
      { repositoryId: 'repo', key: 'tyravex.discord.nodejs' },
      { repositoryId: 'other', key: 'tyravex.discord.nodejs' },
    ]);
    db.egg.findMany.mockResolvedValue([
      row('1.1.0', 1),
      row('1.2.0', 2),
      row('1.0.0', 4, 'other'),
    ]);
    const result = await library.list(42, {});
    expect(result.pagination.total).toBe(2);
    expect(result.items.map((item) => item.serviceCount)).toEqual([3, 4]);
  });
  it('does not fetch versions for a page without any families', async () => {
    expect((await library.list(42, { page: '2' })).items).toEqual([]);
    expect(db.egg.findMany).not.toHaveBeenCalled();
  });
  it('filters private tags before merging family metadata', async () => {
    await library.list(42, { tag: 'my-tag' });
    expect(db.egg.groupBy.mock.calls[0][0].where.AND).toEqual(
      testMatch.arrayContaining([
        testMatch.objectContaining({ tagAssignments: testMatch.any(Object) }),
      ]),
    );
    expect(
      db.egg.findMany.mock.calls[0][0].include.tagAssignments.where,
    ).toBeDefined();
  });
});
