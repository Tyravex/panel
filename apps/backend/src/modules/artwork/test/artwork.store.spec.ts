import sharp from 'sharp';
import { ArtworkStore } from '../artwork.store';
describe('Artwork upload validation', () => {
  const store = new ArtworkStore();
  it('fully decodes and normalizes an image to WebP', async () => {
    const input = await sharp({
      create: { width: 24, height: 12, channels: 3, background: '#7791ff' },
    })
      .png()
      .toBuffer();
    const result = await store.normalize(input);
    expect(result).toMatchObject({ mime: 'image/webp', width: 24, height: 12 });
    expect((await sharp(result.data).metadata()).format).toBe('webp');
  });
  it.each([
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    Buffer.from('not an image'),
    Buffer.alloc(5 * 1024 * 1024 + 1),
  ])('rejects invalid or oversized image input', async (input) => {
    await expect(store.normalize(input)).rejects.toThrow();
  });
  it('rejects truncated PNG content despite a valid signature', async () => {
    const input = await sharp({
      create: { width: 200, height: 200, channels: 3, background: '#333333' },
    })
      .png()
      .toBuffer();
    await expect(store.normalize(input.subarray(0, 40))).rejects.toThrow();
  });
  it('preserves every RGB pixel in a 64x64 Minecraft PNG icon', async () => {
    const pixels = Buffer.from(
      Array.from({ length: 64 * 64 * 3 }, (_, index) => (index * 17) % 256),
    );
    const input = await sharp(pixels, {
      raw: { width: 64, height: 64, channels: 3 },
    })
      .png()
      .toBuffer();
    const normalized = await store.normalize(input);
    const decoded = await sharp(normalized.data).removeAlpha().raw().toBuffer();
    expect(decoded).toEqual(pixels);
    expect(normalized).toMatchObject({
      width: 64,
      height: 64,
      mime: 'image/webp',
    });
  });
});
