import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { BrandingAssetStore } from '../branding-asset.store';
import { normalizeBrandingImage } from '../branding-image';
import { brandingStoragePrismaFake } from './branding-storage-prisma.fake';

describe('Branding image normalization and storage', () => {
  let directory: string;
  let store: BrandingAssetStore;
  const previous = process.env.PANEL_BRANDING_DIRECTORY;
  const sample = () =>
    sharp({
      create: { width: 600, height: 100, channels: 4, background: '#7791ff' },
    })
      .png()
      .toBuffer();

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'tyravex-branding-test-'));
    process.env.PANEL_BRANDING_DIRECTORY = directory;
    store = new BrandingAssetStore(brandingStoragePrismaFake().prisma);
  });
  afterEach(async () => {
    if (previous === undefined) delete process.env.PANEL_BRANDING_DIRECTORY;
    else process.env.PANEL_BRANDING_DIRECTORY = previous;
    if (
      !resolve(directory).startsWith(
        join(resolve(tmpdir()), 'tyravex-branding-test-'),
      )
    )
      throw new Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  });

  it('keeps a horizontal logo proportional and strips source metadata', async () => {
    const data = await normalizeBrandingImage(await sample(), 'logo');
    const metadata = await sharp(data).metadata();
    expect(metadata).toMatchObject({ format: 'webp', width: 600, height: 100 });
    expect(metadata.exif).toBeUndefined();
  });

  it('generates square PNG icons at browser and home-screen sizes', async () => {
    const { hash } = await store.upload('icon', await sample());
    for (const size of [32, 180, 512] as const) {
      const data = await store.image('icon', hash, size);
      expect(await sharp(data).metadata()).toMatchObject({
        format: 'png',
        width: size,
        height: size,
        hasAlpha: true,
      });
    }
    await store.assertExists('icon', hash);
  });

  it('deduplicates normalized assets and serves exactly the stored content', async () => {
    const image = await sample();
    const first = await store.upload('logo', image);
    expect(await store.upload('logo', image)).toEqual(first);
    const data = await store.image('logo', first.hash);
    expect(createHash('sha256').update(data).digest('hex')).toBe(first.hash);
    expect(await readFile(join(directory, `logo-${first.hash}.webp`))).toEqual(
      data,
    );
  });

  it.each([
    Buffer.from('not an image'),
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    Buffer.alloc(5 * 1024 * 1024 + 1),
  ])('rejects unsupported, invalid and oversized uploads', async (input) => {
    await expect(store.upload('icon', input)).rejects.toThrow(
      'INVALID_BRANDING_IMAGE',
    );
  });

  it('rejects missing and modified assets instead of accepting arbitrary filesystem content', async () => {
    await expect(store.assertExists('logo', '0'.repeat(64))).rejects.toThrow(
      'BRANDING_ASSET_NOT_FOUND',
    );
    const { hash } = await store.upload('logo', await sample());
    await writeFile(join(directory, `logo-${hash}.webp`), 'modified');
    await expect(store.assertExists('logo', hash)).rejects.toThrow(
      'BRANDING_ASSET_NOT_FOUND',
    );
    expect(() => store.image('logo', '../manifest')).toThrow(
      'INVALID_BRANDING_ASSET',
    );
  });
});
