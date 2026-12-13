import { randomBytes } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { readSetupToken } from './setup-token';

/** Called only after confirming first-run eligibility, before constructing the token guard. */
export function prepareSetupToken(
  options: { file?: string; directory?: string; material?: string } = {},
) {
  const file =
    options.file ?? resolve(options.directory ?? 'storage', 'setup-token');
  if (!isAbsolute(file) || /[\r\n\0]/.test(file))
    throw new Error('SETUP_TOKEN_FILE_REQUIRED');
  if (
    options.material !== undefined &&
    !/^[a-f0-9]{64}$/.test(options.material)
  )
    throw new Error('SETUP_TOKEN_FILE_INVALID');
  // Refuse existing links in the full path; never replace an operator-selected target.
  for (let current = file; ; current = dirname(current)) {
    try {
      const stat = lstatSync(current);
      if (stat.isSymbolicLink() || (current !== file && !stat.isDirectory()))
        throw new Error('SETUP_TOKEN_FILE_UNSAFE');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (current === dirname(current)) break;
  }
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  try {
    writeFileSync(
      file,
      `${options.material ?? randomBytes(32).toString('hex')}\n`,
      { flag: 'wx', mode: 0o600 },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const token = readSetupToken(file);
  if (options.material !== undefined && token !== options.material)
    throw new Error('SETUP_TOKEN_CONFLICT');
  return { file, token };
}

/** Rotation is restricted to the offline reset path, after a committed database reset. */
export function rotateSetupToken(options: {
  file?: string;
  directory?: string;
}) {
  const existing = prepareSetupToken(options);
  const temporary = `${existing.file}.${randomBytes(12).toString('hex')}.tmp`;
  try {
    writeFileSync(temporary, `${randomBytes(32).toString('hex')}\n`, {
      flag: 'wx',
      mode: 0o600,
    });
    renameSync(temporary, existing.file);
  } catch (error) {
    try {
      unlinkSync(temporary);
    } catch {
      // Preserve the original rotation failure; the private temporary file may need host cleanup.
    }
    throw error;
  }
}
