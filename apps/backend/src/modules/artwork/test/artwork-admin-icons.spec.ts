import { ArtworkController } from '../artwork.controller';
import { ArtworkService } from '../artwork.service';

describe('admin service icon boundaries', () => {
  it('requires service management permission before reading another owner gallery', () => {
    const service = { forService: jest.fn() };
    const controller = new ArtworkController(service as never);
    expect(() =>
      controller.adminServiceArtwork(
        { user: { id: 7, permissions: [] } } as never,
        'service',
      ),
    ).toThrow();
    expect(service.forService).not.toHaveBeenCalled();
  });
  it('limits admin image access to artwork available for that specific service', async () => {
    const service = new ArtworkService({} as never, {} as never);
    const forService = jest.spyOn(service, 'forService').mockResolvedValue({
      choices: [
        {
          id: 'choice',
          isEnabled: true,
          iconAssetId: 'allowed',
          bannerAssetId: null,
        },
      ],
    } as never);
    const image = jest
      .spyOn(service, 'image')
      .mockResolvedValue(Buffer.from('verified icon'));
    await expect(
      service.adminImageForService('service', 'foreign', 7),
    ).rejects.toThrow();
    expect(image).not.toHaveBeenCalled();
    await expect(
      service.adminImageForService('service', 'allowed', 7),
    ).resolves.toEqual(Buffer.from('verified icon'));
    expect(forService).toHaveBeenCalledWith('service', 7, true);
    expect(image).toHaveBeenCalledWith('allowed', 7, true);
  });
});
