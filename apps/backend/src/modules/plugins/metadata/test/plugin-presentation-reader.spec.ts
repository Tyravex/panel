import { readPluginFile } from '../../storage/plugin-file-reader';
import { readPresentationManifest } from '../plugin-presentation-reader';

jest.mock('../../storage/plugin-file-reader', () => ({
  readPluginFile: jest.fn(),
}));
const read = jest.mocked(readPluginFile);

describe('Bounded optional presentation manifest reader', () => {
  beforeEach(() => jest.resetAllMocks());
  it('uses the existing managed-storage reader with a small limit', async () => {
    read.mockResolvedValue(Buffer.from('{"id":"example"}'));
    expect(await readPresentationManifest('owned/package')).toEqual({
      id: 'example',
    });
    expect(read).toHaveBeenCalledWith('owned/package/manifest.json', 64 * 1024);
  });
  it.each([Buffer.from([0xff]), Buffer.from('{broken')])(
    'rejects invalid UTF-8 or JSON',
    async (buffer) => {
      read.mockResolvedValue(buffer);
      await expect(readPresentationManifest('owned/package')).rejects.toThrow();
    },
  );
});
