import { createHash } from 'node:crypto';
import type { ArtworkChoice } from '@shared/types';
import { EggArtworkImportService } from '../egg-artwork-import.service';
describe('repository Egg artwork import', () => {
  const bytes = Buffer.from('verified image'),
    sha256 = createHash('sha256').update(bytes).digest('hex'),
    commit = 'a'.repeat(40);
  function setup(hash = sha256) {
    const egg = {
      id: 'egg',
      repositoryId: 'repo',
      key: 'bot',
      name: 'Bot',
      version: '1.0.0',
      manifest: {
        artwork: { banner: { path: 'art/banner.webp', sha256: hash } },
      },
      provenance: {
        url: `https://raw.githubusercontent.com/org/repo/${commit}/eggs/bot.json`,
        commit,
      },
    };
    const tx = {
      artworkChoice: {
        upsert: jest.fn<
          Promise<unknown>,
          [{ create: Omit<ArtworkChoice, 'version'> }]
        >(),
      },
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      egg: { findUnique: jest.fn().mockResolvedValue(egg) },
      $transaction: jest.fn((fn: (transaction: typeof tx) => Promise<void>) =>
        fn(tx),
      ),
    };
    const artwork = { upload: jest.fn().mockResolvedValue({ id: 'asset' }) },
      download = { download: jest.fn().mockResolvedValue(bytes) };
    return {
      egg,
      tx,
      artwork,
      download,
      importer: new EggArtworkImportService(
        db as never,
        artwork as never,
        download as never,
      ),
    };
  }
  it('publishes only source choices after digest verification, leaving manual choices untouched', async () => {
    const h = setup();
    await expect(h.importer.import('egg', 7)).resolves.toEqual({ imported: 1 });
    expect(h.download.download).toHaveBeenCalledWith(
      `https://raw.githubusercontent.com/org/repo/${commit}/art/banner.webp`,
    );
    expect(h.tx.artworkChoice.upsert.mock.calls[0][0].create).toMatchObject({
      targetKind: 'EGG_SOURCE',
      bannerAssetId: 'asset',
      isDefault: true,
    });
  });
  it('preserves published choices when the declared digest is wrong', async () => {
    const h = setup('b'.repeat(64));
    await expect(h.importer.import('egg', 7)).rejects.toThrow(
      'EGG_ARTWORK_HASH_MISMATCH',
    );
    expect(h.artwork.upload).not.toHaveBeenCalled();
    expect(h.tx.artworkChoice.upsert).not.toHaveBeenCalled();
  });
  it('reports the outdated target constraint without reporting a download failure', async () => {
    const h = setup();
    h.tx.artworkChoice.upsert.mockRejectedValue({
      cause: {
        originalCode: '23514',
        originalMessage:
          'new row violates check constraint "ArtworkChoice_target_check"',
      },
    });
    await expect(h.importer.import('egg', 7)).rejects.toThrow(
      'EGG_ARTWORK_SCHEMA_OUTDATED',
    );
    expect(h.tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it('does not misclassify other database errors as outdated artwork schema', async () => {
    const h = setup();
    const error = {
      cause: { originalCode: '23514', originalMessage: 'another_check' },
    };
    h.tx.artworkChoice.upsert.mockRejectedValue(error);
    await expect(h.importer.import('egg', 7)).rejects.toBe(error);
  });
  it('imports gallery choices under the same Egg target with stable separate IDs', async () => {
    const h = setup();
    Object.assign(h.egg.manifest.artwork, {
      icons: [
        {
          id: 'grass',
          name: 'Grass',
          image: { path: 'art/grass.png', sha256 },
        },
      ],
    });
    await expect(h.importer.import('egg', 7)).resolves.toEqual({ imported: 2 });
    const creates = h.tx.artworkChoice.upsert.mock.calls.map(
      (call) => call[0].create,
    );
    expect(creates[0].targetKey).toBe(creates[1].targetKey);
    expect(creates[0].id).not.toBe(creates[1].id);
    expect(creates.map((choice) => choice.isDefault)).toEqual([true, false]);
    expect(creates[1]).toMatchObject({
      name: 'Grass',
      targetKind: 'EGG_SOURCE',
      iconAssetId: 'asset',
    });
  });
});
