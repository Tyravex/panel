import { randomBytes } from 'node:crypto';
import { newTotpSecret, recoveryCodes, totpCode, verifyTotp } from '../totp';
import { decryptSecuritySecret, encryptSecuritySecret } from '../secret-vault';

describe('MFA primitives', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('matches RFC 6238 SHA1 test vector at %s', (time, code) => {
    expect(
      totpCode(
        'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        BigInt(Math.floor(Number(time) / 30)),
        8,
      ),
    ).toBe(code);
  });
  it('rejects replayed TOTP counters and only permits a bounded time window', () => {
    const secret = newTotpSecret(),
      now = 120000,
      counter = 4n,
      code = totpCode(secret, counter);
    expect(verifyTotp(secret, code, null, now)).toBe(counter);
    expect(verifyTotp(secret, code, counter, now)).toBeNull();
    expect(verifyTotp(secret, code, null, now + 90000)).toBeNull();
    expect(verifyTotp(secret, 'malformed', null, now)).toBeNull();
  });
  it('generates high-entropy recovery codes without persisting their plaintext representation', () => {
    const recovery = recoveryCodes();
    expect(new Set(recovery.codes).size).toBe(10);
    expect(recovery.hashes).toHaveLength(10);
    expect(recovery.hashes[0]).not.toContain(recovery.codes[0]);
  });
  it('authenticates encrypted secrets, including their account-bound purpose', () => {
    const previous = process.env.PANEL_SECURITY_KEY;
    process.env.PANEL_SECURITY_KEY = randomBytes(32).toString('base64');
    try {
      const ciphertext = encryptSecuritySecret('private-secret', 'mfa:7');
      expect(ciphertext).not.toContain('private-secret');
      expect(decryptSecuritySecret(ciphertext, 'mfa:7')).toBe('private-secret');
      expect(() => decryptSecuritySecret(ciphertext, 'mfa:8')).toThrow();
    } finally {
      if (previous === undefined) delete process.env.PANEL_SECURITY_KEY;
      else process.env.PANEL_SECURITY_KEY = previous;
    }
  });
});
