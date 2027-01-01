import { CanvasSoftwareProvider } from '../providers/canvas-software.provider';
import { fingerprintMinecraftArtifact } from '../providers/official-minecraft-artifact';
jest.mock('../providers/official-minecraft-artifact', () => ({
  fingerprintMinecraftArtifact: jest.fn(),
}));
describe('Canvas stable metadata and immutable artifact selection', () => {
  const row = {
    result: 'SUCCESS',
    isExperimental: false,
    buildNumber: 1070,
    channelVersion: '26.3',
    downloadUrl:
      'https://jenkins.canvasmc.io/job/Canvas/1070/artifact/canvas-server/build/libs/canvas-build.1070.jar',
  };
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .mocked(fingerprintMinecraftArtifact)
      .mockResolvedValue({ sha256: 'a'.repeat(64), bytes: 56545687 });
  });
  const provider = (builds: unknown[]) =>
    new CanvasSoftwareProvider({
      getJson: jest.fn().mockResolvedValue({ builds }),
    });
  it('pins the exact stable game/build and artifact bytes', async () => {
    await expect(provider([row]).resolve('26.3')).resolves.toMatchObject({
      engine: 'canvas',
      gameVersion: '26.3',
      version: '1070',
      sha256: 'a'.repeat(64),
    });
    expect(fingerprintMinecraftArtifact).toHaveBeenCalledWith(row.downloadUrl);
  });
  it('does not silently use experimental builds', async () => {
    await expect(
      provider([{ ...row, isExperimental: true }]).resolve('26.3'),
    ).rejects.toThrow('SOFTWARE_VERSION_UNAVAILABLE');
    expect(fingerprintMinecraftArtifact).not.toHaveBeenCalled();
  });
  it('deduplicates supported stable game versions', async () => {
    await expect(
      provider([row, row, { ...row, channelVersion: '1.21.8' }]).versions(),
    ).resolves.toEqual(['26.3']);
  });
  it.each([
    'https://localhost/evil.jar',
    row.downloadUrl + '?x=1',
    row.downloadUrl.replace('/1070/', '/1071/'),
    'http://jenkins.canvasmc.io/server.jar',
  ])('rejects a substituted download URL %s', async (downloadUrl) => {
    await expect(
      provider([{ ...row, downloadUrl }]).resolve('26.3'),
    ).rejects.toThrow('SOFTWARE_PROVIDER_INVALID');
    expect(fingerprintMinecraftArtifact).not.toHaveBeenCalled();
  });
  it('rejects an unavailable requested build and older Java game line', async () => {
    await expect(provider([row]).resolve('26.3', '1071')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
    await expect(provider([row]).resolve('1.21.8')).rejects.toThrow(
      'SOFTWARE_VERSION_INVALID',
    );
  });
});
