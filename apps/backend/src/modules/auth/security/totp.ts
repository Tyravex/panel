import {
  createHmac,
  randomBytes,
  timingSafeEqual,
  createHash,
} from 'node:crypto';
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() {
  let bits = 0,
    accumulator = 0,
    output = '';
  for (const byte of randomBytes(20)) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += alphabet[(accumulator >>> bits) & 31];
    }
  }
  if (bits) output += alphabet[(accumulator << (5 - bits)) & 31];
  return output;
}
function decodeBase32(secret: string) {
  let bits = 0,
    accumulator = 0;
  const bytes: number[] = [];
  for (const letter of secret.replace(/=+$/, '').toUpperCase()) {
    const value = alphabet.indexOf(letter);
    if (value < 0) throw new Error('Invalid TOTP secret');
    accumulator = (accumulator << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}
export function totpCode(secret: string, counter: bigint, digits = 6) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(counter);
  const hmac = createHmac('sha1', decodeBase32(secret))
    .update(message)
    .digest();
  const offset = hmac[hmac.length - 1] & 15;
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return String(number).padStart(digits, '0');
}
export function verifyTotp(
  secret: string,
  code: string,
  lastCounter: bigint | null = null,
  now = Date.now(),
) {
  if (!/^\d{6}$/.test(code)) return null;
  const current = BigInt(Math.floor(now / 30000));
  for (const delta of [0n, -1n, 1n]) {
    const counter = current + delta;
    if (counter < 0n || (lastCounter !== null && counter <= lastCounter))
      continue;
    if (
      timingSafeEqual(Buffer.from(code), Buffer.from(totpCode(secret, counter)))
    )
      return counter;
  }
  return null;
}
export const tokenHash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export function recoveryCodes() {
  const codes = Array.from({ length: 10 }, () =>
    randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g)!.join('-'),
  );
  return {
    codes,
    hashes: codes.map((code) => tokenHash(code.replaceAll('-', ''))),
  };
}
