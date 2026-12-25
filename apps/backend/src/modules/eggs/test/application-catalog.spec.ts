import { asyncFixture } from '@/common/test/async-fixture';
import { validateApplicationCatalog } from '../catalog/application-catalog.validator';
import { ApplicationCatalogService } from '../catalog/application-catalog.service';

const application = {
  id: 'dynamica',
  name: 'Dynamica',
  platform: 'discord',
  runtime: 'nodejs',
  status: 'INSTALLABLE',
  upstreamUrl: 'https://github.com/DynamicaBot/Dynamica-V2',
  description: 'Dynamic voice channels',
  requirements: ['Existing PostgreSQL database'],
  eggKey: 'tyravex.discord.nodejs',
  profileId: 'dynamica',
};
describe('Application discovery catalog', () => {
  const previousFile = process.env.EGG_APPLICATION_CATALOG_FILE;
  beforeEach(() => {
    delete process.env.EGG_APPLICATION_CATALOG_FILE;
  });
  afterAll(() => {
    if (previousFile === undefined)
      delete process.env.EGG_APPLICATION_CATALOG_FILE;
    else process.env.EGG_APPLICATION_CATALOG_FILE = previousFile;
  });
  it('accepts an executable target and a preview with explicit requirements', () => {
    expect(
      validateApplicationCatalog({
        schemaVersion: 1,
        applications: [
          application,
          {
            ...application,
            id: 'preview',
            status: 'PREVIEW',
            eggKey: undefined,
            profileId: undefined,
          },
        ],
      }),
    ).toHaveLength(2);
  });
  it('refuses duplicate IDs, undeclared fields, missing targets and misleading previews', () => {
    for (const entries of [
      [application, application],
      [{ ...application, command: 'sh install.sh' }],
      [{ ...application, profileId: undefined }],
      [{ ...application, status: 'PREVIEW', requirements: [] }],
      [
        {
          ...application,
          upstreamUrl: 'https://user:token@github.com/owner/bot',
        },
      ],
    ]) {
      expect(() =>
        validateApplicationCatalog({ schemaVersion: 1, applications: entries }),
      ).toThrow();
    }
  });
  it('pins the catalog, coalesces concurrent requests and caches copies of validated data', async () => {
    const remote = {
      getJson: jest
        .fn()
        .mockResolvedValueOnce({ sha: 'a'.repeat(40) })
        .mockResolvedValueOnce({
          schemaVersion: 1,
          applications: [application],
        }),
    };
    const service = new ApplicationCatalogService(remote);
    const [first, second] = await Promise.all([service.get(), service.get()]);
    expect(first.commit).toBe('a'.repeat(40));
    expect(remote.getJson).toHaveBeenLastCalledWith(
      `https://raw.githubusercontent.com/Tyravex/tyravex-eggs/${'a'.repeat(40)}/applications.json`,
    );
    first.applications.length = 0;
    expect(second.applications).toHaveLength(1);
    expect((await service.get()).applications).toHaveLength(1);
    expect(remote.getJson).toHaveBeenCalledTimes(2);
  });
  it('does not cache malformed source data', async () => {
    const remote = {
      getJson: jest.fn().mockImplementation(
        asyncFixture((url: string) =>
          url.includes('api.github.com')
            ? { sha: 'a'.repeat(40) }
            : {
                schemaVersion: 1,
                applications: [{ ...application, status: 'UNKNOWN' }],
              },
        ),
      ),
    };
    const service = new ApplicationCatalogService(remote);
    await expect(service.get()).rejects.toThrow();
    await expect(service.get()).rejects.toThrow();
    expect(remote.getJson).toHaveBeenCalledTimes(4);
  });
});
