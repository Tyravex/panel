import sharp from 'sharp';
import { normalizeAvatar } from '../avatar-image';
describe('avatar image normalization', () => {
  it('decodes and rewrites an image to a bounded square WebP', async () => {
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: '#797cff' },
    })
      .png()
      .toBuffer();
    const output = await normalizeAvatar(input);
    expect(output).toMatch(/^data:image\/webp;base64,/);
    const image = await sharp(
      Buffer.from(output.split(',')[1], 'base64'),
    ).metadata();
    expect(image).toMatchObject({ width: 256, height: 256, format: 'webp' });
    expect(image.exif).toBeUndefined();
  });
  it.each([
    undefined,
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    Buffer.from('not an image'),
    Buffer.alloc(5 * 1024 * 1024 + 1),
  ])(
    'rejects missing, unsupported, corrupt or oversized input',
    async (input) => {
      await expect(normalizeAvatar(input)).rejects.toThrow('INVALID_AVATAR');
    },
  );
});
