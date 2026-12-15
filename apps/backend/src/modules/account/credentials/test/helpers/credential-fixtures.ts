import { generateKeyPairSync } from 'node:crypto';

const wire = (...parts: Buffer[]) =>
  Buffer.concat(
    parts.map((part) => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(part.length);
      return Buffer.concat([size, part]);
    }),
  );

export function fixturePublicKey() {
  const key = generateKeyPairSync('ed25519').publicKey.export({
    format: 'jwk',
  });
  return `ssh-ed25519 ${wire(Buffer.from('ssh-ed25519'), Buffer.from(key.x!, 'base64url')).toString('base64')}`;
}
