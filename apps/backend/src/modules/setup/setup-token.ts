import { createHash, timingSafeEqual } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
} from 'node:fs';
import { isAbsolute } from 'node:path';

export function readSetupToken(file: string | undefined): string {
  if (!file || !isAbsolute(file)) throw new Error('SETUP_TOKEN_FILE_REQUIRED');
  if (lstatSync(file).isSymbolicLink())
    throw new Error('SETUP_TOKEN_FILE_UNSAFE');
  const descriptor = openSync(
    file,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
  );
  try {
    const stat = fstatSync(descriptor);
    if (
      !stat.isFile() ||
      stat.size > 256 ||
      (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)
    )
      throw new Error('SETUP_TOKEN_FILE_UNSAFE');
    const token = readFileSync(descriptor, 'utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new Error('SETUP_TOKEN_FILE_INVALID');
    return token;
  } finally {
    closeSync(descriptor);
  }
}

export function setupTokenDigest(
  file = process.env.TYRAVEX_SETUP_TOKEN_FILE,
): Buffer {
  return createHash('sha256').update(readSetupToken(file)).digest();
}

export function matchesSetupToken(token: unknown, digest: Buffer): boolean {
  return (
    typeof token === 'string' &&
    /^[a-f0-9]{64}$/.test(token) &&
    timingSafeEqual(createHash('sha256').update(token).digest(), digest)
  );
}
