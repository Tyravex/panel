import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareSetupToken } from '../setup-token-file';
import { matchesSetupToken, setupTokenDigest } from '../setup-token';

describe('shared Docker and native setup token file', () => {
  const root = mkdtempSync(join(tmpdir(), 'tyravex-setup-token-'));
  afterAll(() => {
    if (
      !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
      !basename(root).startsWith('tyravex-setup-token-')
    )
      throw new Error('Unsafe test cleanup');
    rmSync(root, { recursive: true, force: true });
  });
  it('creates a protected random token without Docker material and reuses it on restart', () => {
    const directory = join(root, 'native');
    const first = prepareSetupToken({ directory });
    expect(first.file).toBe(join(directory, 'setup-token'));
    expect(first.token).toMatch(/^[a-f0-9]{64}$/);
    expect(readFileSync(first.file, 'utf8')).toBe(`${first.token}\n`);
    expect(prepareSetupToken({ directory })).toEqual(first);
    expect(matchesSetupToken(first.token, setupTokenDigest(first.file))).toBe(
      true,
    );
    if (process.platform !== 'win32')
      expect(lstatSync(first.file).mode & 0o777).toBe(0o600);
  });
  it('uses the operator-selected file and keeps the Docker host and runtime codes identical', () => {
    const file = join(root, 'custom', 'installation-code');
    const material = 'ab'.repeat(32);
    expect(prepareSetupToken({ file, material })).toEqual({
      file,
      token: material,
    });
    expect(prepareSetupToken({ file, material }).token).toBe(material);
    expect(() =>
      prepareSetupToken({ file, material: 'cd'.repeat(32) }),
    ).toThrow('SETUP_TOKEN_CONFLICT');
    expect(readFileSync(file, 'utf8').trim()).toBe(material);
  });
  it('rejects malformed or relative configuration without writing token files', () => {
    expect(() => prepareSetupToken({ file: 'relative/setup-token' })).toThrow(
      'SETUP_TOKEN_FILE_REQUIRED',
    );
    expect(() =>
      prepareSetupToken({ file: join(root, 'line\nbreak') }),
    ).toThrow('SETUP_TOKEN_FILE_REQUIRED');
    expect(() =>
      prepareSetupToken({ directory: root, material: 'malformed' }),
    ).toThrow('SETUP_TOKEN_FILE_INVALID');
  });
  it('does not replace an invalid existing file or follow a linked parent', () => {
    const file = join(root, 'invalid-token');
    writeFileSync(file, 'keep-this-operator-file', { mode: 0o600 });
    expect(() => prepareSetupToken({ file })).toThrow(
      'SETUP_TOKEN_FILE_INVALID',
    );
    expect(readFileSync(file, 'utf8')).toBe('keep-this-operator-file');
    const linked = join(root, 'linked-parent');
    symlinkSync(join(root, 'native'), linked, 'junction');
    expect(() => prepareSetupToken({ directory: linked })).toThrow(
      'SETUP_TOKEN_FILE_UNSAFE',
    );
  });
  it('refuses overly broad Unix permissions instead of silently adopting the file', () => {
    if (process.platform === 'win32') return;
    const file = join(root, 'public-token');
    writeFileSync(file, 'ab'.repeat(32));
    chmodSync(file, 0o644);
    expect(() => prepareSetupToken({ file })).toThrow(
      'SETUP_TOKEN_FILE_UNSAFE',
    );
  });
});
