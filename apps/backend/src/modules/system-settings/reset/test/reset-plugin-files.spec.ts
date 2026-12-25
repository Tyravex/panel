import { testMatch } from '@/common/test/matchers';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  lstat,
  rename,
  rm,
  symlink,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  removeResetPackageFiles,
  finalizeResetPluginFiles,
} from '../reset-plugin-files';

describe('post-commit reset package cleanup', () => {
  let root: string;
  const old = process.env.TYRAVEX_PLUGIN_STORAGE_DIR;
  const plugin = {
    id: 'test.language',
    storagePath: 'test.language-12345678-1234-1234-1234-123456789abc/package',
  };
  const id = randomUUID();
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'tyravex-reset-files-'));
    process.env.TYRAVEX_PLUGIN_STORAGE_DIR = root;
    await mkdir(join(root, plugin.storagePath), { recursive: true });
    await writeFile(join(root, plugin.storagePath, 'manifest.json'), '{}');
    await writeFile(join(root, 'unrelated.txt'), 'keep');
  });
  afterEach(async () => {
    if (old === undefined) delete process.env.TYRAVEX_PLUGIN_STORAGE_DIR;
    else process.env.TYRAVEX_PLUGIN_STORAGE_DIR = old;
    if (
      !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
      !basename(root).startsWith('tyravex-reset-files-')
    )
      throw new Error('Unsafe reset fixture cleanup');
    await rm(root, { recursive: true, force: true });
  });
  const journal = () => ({ root, packages: [plugin] });
  it('removes only the reviewed package and can repeat cleanup after lost acknowledgement', async () => {
    await removeResetPackageFiles(id, journal());
    await expect(lstat(join(root, plugin.storagePath))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(await readFile(join(root, 'unrelated.txt'), 'utf8')).toBe('keep');
    await expect(
      removeResetPackageFiles(id, journal()),
    ).resolves.toBeUndefined();
  });
  it('resumes a package moved into the reset quarantine before interruption', async () => {
    const operation = join(root, '.resetting', id);
    await mkdir(operation, { recursive: true });
    const parent = plugin.storagePath.split('/')[0];
    await rename(join(root, parent), join(operation, parent));
    await removeResetPackageFiles(id, journal());
    await expect(lstat(join(operation, parent))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
  it('rejects root changes and traversal before removing any reviewed files', async () => {
    await expect(
      removeResetPackageFiles(id, { ...journal(), root: join(root, 'other') }),
    ).rejects.toThrow('RESET_PLUGIN_STORAGE_INVALID');
    await expect(
      removeResetPackageFiles(id, {
        root,
        packages: [{ ...plugin, storagePath: '../outside/package' }],
      }),
    ).rejects.toThrow('RESET_PLUGIN_STORAGE_INVALID');
    expect(
      await readFile(join(root, plugin.storagePath, 'manifest.json'), 'utf8'),
    ).toBe('{}');
  });
  it('rejects a junction inside a package without following or deleting its target', async () => {
    const target = join(root, 'outside');
    await mkdir(target);
    await writeFile(join(target, 'protected.txt'), 'keep');
    await symlink(
      target,
      join(root, plugin.storagePath, 'linked'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    await expect(removeResetPackageFiles(id, journal())).rejects.toThrow(
      'RESET_PLUGIN_STORAGE_INVALID',
    );
    expect(await readFile(join(target, 'protected.txt'), 'utf8')).toBe('keep');
  });
  it('never deletes package files for an uncommitted database receipt', async () => {
    const tx = {
      $queryRaw: jest.fn(),
      systemTask: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ kind: 'PANEL_RESET', status: 'RESET_RUNNING' }),
      },
    };
    const db = { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) };
    await finalizeResetPluginFiles(db as never, id);
    expect(
      await readFile(join(root, plugin.storagePath, 'manifest.json'), 'utf8'),
    ).toBe('{}');
  });
  it('can retry file completion after the final receipt update fails without resetting the database again', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ count: 0n }]),
      systemTask: {
        findUnique: jest.fn().mockImplementation(() => ({
          kind: 'PANEL_RESET',
          status: 'RESET_DB_DONE',
          result: { phase: 'PLUGIN_CLEANUP', pluginFiles: journal() },
          payload: { selection: { mode: 'selective' } },
        })),
        update: jest
          .fn()
          .mockRejectedValueOnce(new Error('lost acknowledgement'))
          .mockResolvedValue({}),
      },
    };
    const db = { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) };
    await expect(finalizeResetPluginFiles(db as never, id)).rejects.toThrow(
      'lost acknowledgement',
    );
    await finalizeResetPluginFiles(db as never, id);
    expect(tx.systemTask.update).toHaveBeenLastCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          status: 'RESET_DONE',
          errorCode: null,
        }),
      }),
    );
  });
});
