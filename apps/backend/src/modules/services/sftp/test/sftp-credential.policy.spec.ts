import {
  sftpEndpoint,
  sftpHash,
  sftpInput,
  sftpSecret,
  sftpSecretMatches,
} from '../sftp-credential.policy';
describe('short lived SFTP credentials', () => {
  it.each([
    'null',
    '[]',
    '{"node":[]}',
    '{"node":{"enabled":true,"host":"localhost","port":"2022"}}',
  ])('rejects malformed endpoint maps without coercion: %s', (raw) => {
    const saved = process.env.SERVICE_SFTP_ENDPOINTS;
    try {
      process.env.SERVICE_SFTP_ENDPOINTS = raw;
      expect(sftpEndpoint('node')).toBeNull();
    } finally {
      if (saved === undefined) delete process.env.SERVICE_SFTP_ENDPOINTS;
      else process.env.SERVICE_SFTP_ENDPOINTS = saved;
    }
  });
  it('binds high entropy secrets to the credential identity', () => {
    const secret = sftpSecret();
    expect(secret).toHaveLength(43);
    const hash = sftpHash('id', secret);
    expect(hash).not.toContain(secret);
    expect(sftpSecretMatches('id', secret, hash)).toBe(true);
    expect(sftpSecretMatches('other', secret, hash)).toBe(false);
    expect(sftpSecretMatches('id', sftpSecret(), hash)).toBe(false);
  });
  it('rejects malformed or partial secret hashes', () => {
    expect(sftpSecretMatches('id', 'a', 'aa')).toBe(false);
    expect(sftpSecretMatches('id', 'a'.repeat(43), 'aa')).toBe(false);
  });
  it.each([0, 61, 1.5, '15'])('rejects unsafe expiry: %s', (ttlMinutes) => {
    expect(() =>
      sftpInput({
        label: 'client',
        writable: false,
        secrets: false,
        ttlMinutes,
      }),
    ).toThrow();
  });
  it('requires an explicitly configured verified endpoint', () => {
    const saved = process.env.SERVICE_SFTP_ENDPOINTS;
    try {
      delete process.env.SERVICE_SFTP_ENDPOINTS;
      expect(sftpEndpoint('node')).toBeNull();
      process.env.SERVICE_SFTP_ENDPOINTS = JSON.stringify({
        node: {
          enabled: true,
          host: 'localhost',
          port: 2022,
          hostKeyFingerprint: 'SHA256:' + 'a'.repeat(43),
        },
      });
      expect(sftpEndpoint('node')?.port).toBe(2022);
      process.env.SERVICE_SFTP_ENDPOINTS =
        '{"node":{"enabled":true,"host":"http://attacker"}}';
      expect(sftpEndpoint('node')).toBeNull();
    } finally {
      if (saved === undefined) delete process.env.SERVICE_SFTP_ENDPOINTS;
      else process.env.SERVICE_SFTP_ENDPOINTS = saved;
    }
  });
});
