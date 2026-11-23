import {
  alias,
  bool,
  hostname,
  integer,
  object,
  prefix,
  publicIp,
} from '../policy/domain-validation';
import { desiredRecords } from '../dns/domain-records';

describe('domain boundaries', () => {
  it('canonicalizes case, IDN and terminal dot', () => {
    expect(hostname('MC.Example.com.')).toBe('mc.example.com');
    expect(hostname('żółw.pl')).toBe('xn--w-uga1v8h.pl');
  });
  it.each([
    'https://mc.example.com',
    'mc.example.com:25565',
    '*.example.com',
    '127.0.0.1',
    'localhost',
    'a..example.com',
    '-a.example.com',
    'foo.local',
    ' mc.example.com',
    'a/b.com',
  ])('rejects unsafe hostname %s', (value) =>
    expect(() => hostname(value)).toThrow(),
  );
  it('rejects reserved and nested prefixes', () => {
    expect(() => prefix('admin', ['admin'])).toThrow();
    expect(() => prefix('foo.bar')).toThrow();
    expect(prefix('survival-2')).toBe('survival-2');
  });
  it('bounds aliases, limits and boolean fields', () => {
    expect(alias(' hello ')).toBe('hello');
    expect(() => alias('a'.repeat(81))).toThrow();
    expect(() => alias('\n')).toThrow();
    expect(() => integer(1.5, 20)).toThrow();
    expect(() => bool('false')).toThrow();
    expect(() => object({ evil: true }, ['enabled'])).toThrow();
  });
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '203.0.113.1',
  ])('rejects non-public IPv4 %s', (value) =>
    expect(() => publicIp(value, 4)).toThrow(),
  );
  it('accepts public IPs and rejects local/documentation IPv6', () => {
    expect(publicIp('1.1.1.1', 4)).toBe('1.1.1.1');
    expect(publicIp('2606:4700:4700::1111', 6)).toBe('2606:4700:4700::1111');
    for (const address of [
      '::1',
      '::ffff:127.0.0.1',
      'fe80::1',
      'fc00::1',
      '2001:db8::1',
    ])
      expect(() => publicIp(address, 6)).toThrow();
  });
  it('uses real Minecraft allocation in SRV and points to an address record', () => {
    const records = desiredRecords(
      'mc.example.com',
      { ipv4: '1.1.1.1', ipv6: null },
      25581,
      true,
    );
    expect(records).toEqual([
      { type: 'A', name: 'mc.example.com', content: '1.1.1.1' },
      {
        type: 'SRV',
        name: '_minecraft._tcp.mc.example.com',
        content: '0 0 25581 mc.example.com',
        port: 25581,
        target: 'mc.example.com',
      },
    ]);
    expect(desiredRecords('bot.example.com', null, null, false)).toEqual([]);
  });
});
