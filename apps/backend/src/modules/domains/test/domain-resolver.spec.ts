import { Resolver } from 'node:dns/promises';
import { DomainResolver } from '../dns/domain-resolver';
import { desiredRecords } from '../dns/domain-records';
import { HYTALE_NETWORK } from '@shared/types';
jest.mock('node:dns/promises', () => ({ Resolver: jest.fn() }));

describe('DNS verification failures and ownership', () => {
  const noData = () =>
    Promise.reject(Object.assign(new Error('no data'), { code: 'ENODATA' }));
  const dns = {
    resolveTxt: jest.fn(),
    resolve4: jest.fn(),
    resolve6: jest.fn(),
    resolveCname: jest.fn(),
    resolveSrv: jest.fn(),
  };
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(Resolver).mockImplementation(() => dns as unknown as Resolver);
    dns.resolve4.mockImplementation(noData);
    dns.resolve6.mockImplementation(noData);
    dns.resolveCname.mockImplementation(noData);
    dns.resolveSrv.mockImplementation(noData);
  });
  it('joins multi-part TXT strings but requires an exact challenge', async () => {
    dns.resolveTxt.mockResolvedValue([['tyravex-verification=', 'proof']]);
    expect(await new DomainResolver().owns('mc.example.net', 'proof')).toBe(
      true,
    );
    expect(await new DomainResolver().owns('mc.example.net', 'other')).toBe(
      false,
    );
  });
  it('does not release manual DNS on a temporary lookup failure', async () => {
    dns.resolve4.mockRejectedValue(
      Object.assign(new Error('timeout'), { code: 'ETIMEOUT' }),
    );
    expect(await new DomainResolver().absent('mc.example.net')).toBe(false);
  });
  it('only confirms absence when every record lookup is absent', async () => {
    expect(await new DomainResolver().absent('mc.example.net')).toBe(true);
    dns.resolveSrv.mockResolvedValue([
      { name: 'old.example.net', port: 25565 },
    ]);
    expect(await new DomainResolver().absent('mc.example.net')).toBe(false);
  });
  it('creates Hytale UDP SRV and keeps a name reserved while that record still exists', async () => {
    expect(
      desiredRecords(
        'hy.example.net',
        { ipv4: '1.1.1.1', ipv6: null },
        5521,
        HYTALE_NETWORK,
      ),
    ).toContainEqual({
      type: 'SRV',
      name: '_hytale._udp.hy.example.net',
      content: '0 0 5521 hy.example.net',
      port: 5521,
      target: 'hy.example.net',
    });
    dns.resolveSrv.mockImplementation(async (name: string) => {
      if (name.startsWith('_hytale.'))
        return [{ name: 'node.example.net', port: 5521 }];
      return noData();
    });
    expect(await new DomainResolver().absent('hy.example.net')).toBe(false);
  });
  it('rejects an unexpected IPv6 route even when IPv4 matches', async () => {
    dns.resolve4.mockResolvedValue(['1.1.1.1']);
    dns.resolve6.mockResolvedValue(['2606:4700:4700::1111']);
    expect(
      await new DomainResolver().matches(
        desiredRecords(
          'mc.example.net',
          { ipv4: '1.1.1.1', ipv6: null },
          25565,
          true,
        ),
      ),
    ).toBe(false);
  });
  it('rejects mixed SRV routes to another service port', async () => {
    dns.resolve4.mockResolvedValue(['1.1.1.1']);
    dns.resolveSrv.mockResolvedValue([
      { name: 'mc.example.net', port: 25565 },
      { name: 'mc.example.net', port: 25566 },
    ]);
    expect(
      await new DomainResolver().matches(
        desiredRecords(
          'mc.example.net',
          { ipv4: '1.1.1.1', ipv6: null },
          25565,
          true,
        ),
      ),
    ).toBe(false);
  });
  it('accepts the exact published Minecraft host and allocated port', async () => {
    dns.resolve4.mockResolvedValue(['1.1.1.1']);
    dns.resolveSrv.mockResolvedValue([
      { name: 'mc.example.net.', port: 25580 },
    ]);
    expect(
      await new DomainResolver().matches(
        desiredRecords(
          'mc.example.net',
          { ipv4: '1.1.1.1', ipv6: null },
          25580,
          true,
        ),
      ),
    ).toBe(true);
  });
});
