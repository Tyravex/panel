import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { readLocalApplicationCatalog } from '../catalog/application-catalog-local';

describe('Development application catalog source', () => {
  const previousMode = process.env.NODE_ENV;
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'tyravex-catalog-'));
  });
  afterEach(async () => {
    if (previousMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousMode;
    if (
      dirname(resolve(directory)) !== resolve(tmpdir()) ||
      !basename(directory).startsWith('tyravex-catalog-')
    )
      throw new Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  });
  it('allows only an absolute configured file in development and rejects malformed JSON', async () => {
    const file = join(directory, 'applications.json');
    await writeFile(file, '{"schemaVersion":1,"applications":[]}');
    process.env.NODE_ENV = 'production';
    await expect(readLocalApplicationCatalog(file)).rejects.toThrow(
      'development',
    );
    process.env.NODE_ENV = 'development';
    await expect(
      readLocalApplicationCatalog('applications.json'),
    ).rejects.toThrow('absolute');
    await expect(readLocalApplicationCatalog(file)).resolves.toEqual({
      schemaVersion: 1,
      applications: [],
    });
    await writeFile(file, 'not JSON');
    await expect(readLocalApplicationCatalog(file)).rejects.toThrow(
      'unavailable',
    );
  });
});
