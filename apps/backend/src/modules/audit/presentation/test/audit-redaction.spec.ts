import { redactAuditMetadata } from '../audit-redaction';
describe('Legacy audit metadata redaction', () => {
  it('redacts nested credentials, credential URLs and bearer values without modifying input', () => {
    const input = {
      name: 'Bot',
      previous: {
        TOKEN: 'secret',
        password: 'password',
        note: 'Bearer sensitive',
      },
      rows: [{ uri: 'mongodb://name:password@db/test' }],
      url: 'https://example.org/file?token=secret',
      normal: '/admin/services/test',
    };
    expect(redactAuditMetadata(input)).toEqual({
      name: 'Bot',
      previous: {
        TOKEN: '[REDACTED]',
        password: '[REDACTED]',
        note: '[REDACTED]',
      },
      rows: [{ uri: '[REDACTED]' }],
      url: '[REDACTED]',
      normal: '/admin/services/test',
    });
    expect(input.previous.TOKEN).toBe('secret');
  });
  it('bounds deeply nested, large legacy data', () => {
    let value: unknown = 'hidden';
    for (let index = 0; index < 30; index++) value = { item: value };
    expect(JSON.stringify(redactAuditMetadata(value))).not.toContain('hidden');
    expect(redactAuditMetadata(Array(600).fill(1))).toHaveLength(500);
  });
});
