import { fixturePublicKey } from './helpers/credential-fixtures';
import {
  apiKeyInput,
  createApiCredential,
  hashCredential,
  apiCredentialId,
} from '../credential-input';
import { sshPublicKey } from '../ssh-public-key';
describe('account credential input boundaries', () => {
  const valid = () => ({
    label: 'Integration',
    scopes: ['services:read'],
    serviceIds: ['service-1'],
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    confirmationPassword: 'fixture',
  });
  it('creates opaque credentials whose database representation is a hash', () => {
    const value = createApiCredential();
    expect(apiCredentialId(value.token)).toBe(value.id);
    expect(value.secretHash).toBe(hashCredential(value.token));
    expect(value.secretHash).not.toContain(value.token);
  });
  it.each([
    { scopes: ['admin:manage'] },
    { scopes: [] },
    { serviceIds: [] },
    { serviceIds: ['one', 'one'] },
    { expiresAt: 'invalid' },
    { expiresAt: new Date(Date.now() + 366 * 86400000).toISOString() },
    { unknown: true },
  ])('rejects invalid limits or scope %j', (change) => {
    expect(() => apiKeyInput({ ...valid(), ...change })).toThrow();
  });
  it('accepts a normalized single public key and discards its comment', () => {
    const key = fixturePublicKey();
    const parsed = sshPublicKey(key + ' workstation');
    expect(parsed.publicKey).toBe(key);
    expect(parsed.fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
  });
  it.each([
    '-----BEGIN PRIVATE KEY-----',
    'ssh-ed25519 invalid',
    'command="shell" ssh-ed25519 AAAA',
    'ssh-dss AAAA',
    'ssh-ed25519 AAAA\nssh-ed25519 AAAA',
  ])('rejects unsafe SSH input %s', (key) => {
    expect(() => sshPublicKey(key)).toThrow();
  });
  it('rejects a blob with trailing wire data', () => {
    const key = fixturePublicKey();
    const [type, data] = key.split(' ');
    expect(() =>
      sshPublicKey(
        type +
          ' ' +
          Buffer.concat([
            Buffer.from(data, 'base64'),
            Buffer.from([1]),
          ]).toString('base64'),
      ),
    ).toThrow();
  });
});
