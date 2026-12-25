import { BadRequestException } from '@nestjs/common';
import { createHash, createPublicKey } from 'node:crypto';

/** Parse a single OpenSSH key without authorized_keys options or executable commands. */
export function sshPublicKey(value: unknown) {
  try {
    if (
      typeof value !== 'string' ||
      value.length > 4096 ||
      // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
      /[\r\n\x00]/.test(value)
    )
      throw new Error();
    const [algorithm, encoded] = value.trim().split(/\s+/, 3);
    if (
      !['ssh-ed25519', 'ssh-rsa'].includes(algorithm) ||
      !encoded ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
    )
      throw new Error();
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.toString('base64') !== encoded) throw new Error();
    let offset = 0;
    const field = () => {
      if (offset + 4 > bytes.length) throw new Error();
      const length = bytes.readUInt32BE(offset);
      offset += 4;
      if (!length || offset + length > bytes.length) throw new Error();
      const result = bytes.subarray(offset, offset + length);
      offset += length;
      return result;
    };
    if (field().toString('utf8') !== algorithm) throw new Error();
    if (algorithm === 'ssh-ed25519') {
      const key = field();
      if (key.length !== 32) throw new Error();
      createPublicKey({
        format: 'jwk',
        key: { kty: 'OKP', crv: 'Ed25519', x: key.toString('base64url') },
      });
    } else {
      const exponent = field(),
        modulus = field();
      if (exponent.length > 5 || exponent[0] & 128 || modulus[0] & 128)
        throw new Error();
      const n = modulus[0] === 0 ? modulus.subarray(1) : modulus;
      const e = exponent[0] === 0 ? exponent.subarray(1) : exponent;
      if (n.length < 256 || n.length > 1024 || !e.length || !n[0])
        throw new Error();
      const key = createPublicKey({
        format: 'jwk',
        key: {
          kty: 'RSA',
          n: n.toString('base64url'),
          e: e.toString('base64url'),
        },
      });
      if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048)
        throw new Error();
    }
    if (offset !== bytes.length) throw new Error();
    return {
      publicKey: `${algorithm} ${encoded}`,
      fingerprint: `SHA256:${createHash('sha256').update(bytes).digest('base64').replace(/=+$/, '')}`,
    };
  } catch {
    throw new BadRequestException('ACCOUNT_SSH_KEY_INVALID');
  }
}
