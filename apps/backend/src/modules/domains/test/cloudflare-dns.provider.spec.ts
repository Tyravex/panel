import { CloudflareDnsProvider } from '../dns/cloudflare-dns.provider';
describe('Cloudflare ownership protection', () => {
  const zone = {
    hostname: 'games.example.com',
    providerZoneId: 'a'.repeat(32),
  };
  const record = {
    type: 'A' as const,
    name: 'mc.games.example.com',
    content: '1.1.1.1',
  };
  const originalFetch = global.fetch;
  const token = process.env.DOMAIN_CLOUDFLARE_API_TOKEN;
  const response = (result: unknown) =>
    ({ ok: true, json: async () => ({ success: true, result }) }) as Response;
  beforeEach(() => {
    process.env.DOMAIN_CLOUDFLARE_API_TOKEN = 'test-only-not-a-credential';
  });
  afterEach(() => {
    global.fetch = originalFetch;
    if (token === undefined) delete process.env.DOMAIN_CLOUDFLARE_API_TOKEN;
    else process.env.DOMAIN_CLOUDFLARE_API_TOKEN = token;
  });
  it('never overwrites a foreign record', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(
        response([
          { id: 'foreign', type: 'A', name: record.name, content: '8.8.8.8' },
        ]),
      );
    global.fetch = fetch;
    await expect(
      new CloudflareDnsProvider().apply(zone, 'domain-1', [record]),
    ).rejects.toThrow('DOMAIN_RECORD_CONFLICT');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.every((call) => call[1].method === 'GET')).toBe(
      true,
    );
  });
  it('recovers a prior successful write without creating duplicates', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(
        response([
          {
            id: 'owned',
            type: 'A',
            name: record.name,
            content: record.content,
            comment: 'tyravex-domain:domain-1',
            proxied: false,
          },
        ]),
      );
    global.fetch = fetch;
    await expect(
      new CloudflareDnsProvider().apply(zone, 'domain-1', [record]),
    ).resolves.toEqual(['owned']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('rejects a mismatched Cloudflare zone', async () => {
    global.fetch = jest.fn().mockResolvedValue(response({ name: 'other.com' }));
    await expect(
      new CloudflareDnsProvider().apply(zone, 'id', [record]),
    ).rejects.toThrow('DOMAIN_ZONE_MISMATCH');
  });
  it('removes only its own marked records', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(
        response([
          { id: 'owned', comment: 'tyravex-domain:domain-1' },
          { id: 'foreign', comment: 'tyravex-domain:other' },
        ]),
      )
      .mockResolvedValueOnce(response({ id: 'owned' }))
      .mockResolvedValueOnce(response([]));
    global.fetch = fetch;
    await new CloudflareDnsProvider().remove(zone, 'domain-1', record.name);
    expect(
      fetch.mock.calls
        .filter((call) => call[1].method === 'DELETE')
        .map((call) => call[0]),
    ).toEqual([expect.stringContaining('/owned')]);
  });
  it('uses fixed API host, bounded timeout and rejects redirects', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response({ id: 'new' }));
    global.fetch = fetch;
    await new CloudflareDnsProvider().apply(zone, 'id', [record]);
    for (const [url, options] of fetch.mock.calls) {
      expect(url).toMatch(
        /^https:\/\/api\.cloudflare\.com\/client\/v4\/zones\//,
      );
      expect(options.redirect).toBe('error');
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
    const body = JSON.parse(fetch.mock.calls[2][1].body);
    expect(body).toMatchObject({
      proxied: false,
      comment: 'tyravex-domain:id',
      ttl: 300,
    });
  });
});
