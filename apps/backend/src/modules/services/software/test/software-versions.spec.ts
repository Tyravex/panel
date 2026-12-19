import { SoftwareVersionsService } from '../software-versions.service';
import { SoftwareViewService } from '../software-view.service';
import { MinecraftVersionsService } from '../../minecraft/minecraft-versions.service';
import { MinecraftSoftwareProvider } from '../providers/minecraft-software.provider';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
describe('Software version catalog boundaries', () => {
  const service = jest.fn(),
    list = jest.fn(),
    provider = jest.fn();
  const versions = new SoftwareVersionsService(
    { service } as unknown as SoftwareViewService,
    { list } as unknown as MinecraftVersionsService,
    { versions: provider } as unknown as MinecraftSoftwareProvider,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    service.mockResolvedValue({
      eggId: 'egg-1',
      egg: {
        manifest: {
          catalog: {
            install: { mode: 'minecraft' },
            minecraft: { versions: { channels: ['release'] } },
          },
        },
      },
    });
    list.mockResolvedValue([
      { id: '1.21.4', channel: 'release' },
      { id: '1.21.3', channel: 'release' },
    ]);
  });
  it('uses an owner-scoped lookup and intersects provider support with Egg policy', async () => {
    provider.mockResolvedValue(['1.21.4', 'unlisted-version']);
    expect(await versions.list('service-1', 'paper', undefined, 7)).toEqual([
      { id: '1.21.4', channel: 'release' },
    ]);
    expect(service).toHaveBeenCalledWith('service-1', 7);
    expect(provider).toHaveBeenCalledWith('paper');
  });
  it('rejects unsupported engines and does not contact external providers', async () => {
    await expect(
      versions.list('service-1', 'unknown-engine', undefined, 7),
    ).rejects.toThrow('SOFTWARE_ENGINE_UNSUPPORTED');
    expect(provider).not.toHaveBeenCalled();
  });
  it('does not fetch providers after an ownership rejection', async () => {
    service.mockRejectedValue(new Error('Service not found'));
    await expect(versions.list('other', 'paper', undefined, 7)).rejects.toThrow(
      'Service not found',
    );
    expect(list).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });
  it('validates Paper and Fabric catalog responses before exposing versions', async () => {
    const getJson = jest
      .fn()
      .mockResolvedValueOnce({
        versions: { '1.21': ['1.21.4', '1.21.3', 123, '../bad'] },
      })
      .mockResolvedValueOnce([
        { version: '1.21.4', stable: true },
        { version: 'invalid space' },
      ])
      .mockResolvedValueOnce({ broken: true });
    const remote = new MinecraftSoftwareProvider({
      getJson,
    } as unknown as RemoteJsonService);
    expect(await remote.versions('paper')).toEqual(['1.21.4', '1.21.3']);
    expect(await remote.versions('fabric')).toEqual(['1.21.4']);
    await expect(remote.versions('paper')).rejects.toThrow(
      'SOFTWARE_PROVIDER_INVALID',
    );
  });
});
