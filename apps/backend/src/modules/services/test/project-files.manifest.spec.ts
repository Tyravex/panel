import { createHash } from 'node:crypto';
import {
  fileProjectBlockers,
  filesDescriptor,
  readFilesManifest,
  validProjectPath,
} from '../files/project-files.manifest';
import type { ServiceInstallCatalog } from '@shared/types';

const file = (path: string) => ({
  path,
  size: 1,
  sha256: createHash('sha256').update('x').digest('hex'),
});
const revision = '12345678-1234-1234-1234-123456789abc';
const catalog: ServiceInstallCatalog = {
  workingDirectory: '/app',
  install: { mode: 'nodejs', packageManager: 'npm' },
  startup: { mode: 'npm-start' },
  profileId: null,
  runtimeVersion: null,
};
describe('Uploaded project manifest', () => {
  it.each([
    '../token',
    '/etc/passwd',
    'C:/data',
    'a\\b',
    '.git/config',
    'node_modules/pkg.js',
    'con.txt',
    'foo./x',
    'a/../b',
    '.venv/bin/python',
    'a\0b',
  ])('rejects unsafe or dependency paths %s', (path) => {
    expect(validProjectPath(path)).toBe(false);
  });
  it('rejects case collisions, file/directory collisions and excessive projects', () => {
    for (const files of [
      [file('Index.js'), file('index.js')],
      [file('src'), file('src/index.js')],
      [{ ...file('a'), size: 9 * 1024 * 1024 }],
    ])
      expect(() => readFilesManifest({ revision, files })).toThrow();
  });
  it('produces the same immutable descriptor regardless of upload order', () => {
    const files = [file('package.json'), file('index.js')];
    expect(filesDescriptor({ revision, files })).toEqual(
      filesDescriptor({ revision, files: [...files].reverse() }),
    );
    expect(filesDescriptor({ revision, files })).toMatchObject({
      kind: 'files',
      fileCount: 2,
      totalBytes: 2,
    });
  });
  it('validates application entrypoints and dependency manifests without requiring Git', () => {
    expect(fileProjectBlockers(null, catalog)).toEqual([
      'PROJECT_FILES_REQUIRED',
    ]);
    expect(
      fileProjectBlockers({ revision, files: [file('index.js')] }, catalog),
    ).toEqual(['PROJECT_PACKAGE_REQUIRED']);
    const manifest = {
      revision,
      files: [file('package.json'), file('index.js')],
    };
    expect(fileProjectBlockers(manifest, catalog, '{}')).toEqual([
      'PROJECT_START_SCRIPT_REQUIRED',
    ]);
    expect(
      fileProjectBlockers(
        manifest,
        catalog,
        '{"scripts":{"start":"node index.js"}}',
      ),
    ).toEqual([]);
    expect(
      fileProjectBlockers(
        manifest,
        {
          ...catalog,
          startup: { mode: 'node-file', entrypoint: 'dist/main.js' },
        },
        '{"scripts":{"build":"tsc"}}',
      ),
    ).toEqual([]);
  });
});
