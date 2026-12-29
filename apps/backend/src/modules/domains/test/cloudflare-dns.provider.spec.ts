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
  const mockFetch = () =>
    jest.fn<ReturnType<typeof global.fetch>, Parameters<typeof global.fetch>>();
  const token = process.env.DOMAIN_CLOUDFLARE_API_TOKEN;
  const response = (result: unknown) =>
    ({
      ok: true,
      json: () => Promise.resolve({ success: true, result }),
    }) as Response;
  beforeEach(() => {
    process.env.DOMAIN_CLOUDFLARE_API_TOKEN = 'test-only-not-a-credential';
  });
  afterEach(() => {
    global.fetch = originalFetch;
    if (token === undefined) delete process.env.DOMAIN_CLOUDFLARE_API_TOKEN;
    else process.env.DOMAIN_CLOUDFLARE_API_TOKEN = token;
  });
  it('never overwrites a foreign record', async () => {
    const fetch = mockFetch()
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
    expect(fetch.mock.calls.every((call) => call[1]?.method === 'GET')).toBe(
      true,
    );
  });
  it('recovers a prior successful write without creating duplicates', async () => {
    const fetch = mockFetch()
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
    global.fetch = mockFetch().mockResolvedValue(
      response({ name: 'other.com' }),
    );
    await expect(
      new CloudflareDnsProvider().apply(zone, 'id', [record]),
    ).rejects.toThrow('DOMAIN_ZONE_MISMATCH');
  });
  it('removes only its own marked records', async () => {
    const fetch = mockFetch()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(
        response([
          { id: 'owned', comment: 'tyravex-domain:domain-1' },
          { id: 'foreign', comment: 'tyravex-domain:other' },
        ]),
      )
      .mockResolvedValueOnce(response({ id: 'owned' }))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response([]));
    global.fetch = fetch;
    await new CloudflareDnsProvider().remove(zone, 'domain-1', record.name);
    expect(
      fetch.mock.calls
        .filter((call) => call[1]?.method === 'DELETE')
        .map((call) => call[0]),
    ).toEqual([expect.stringContaining('/owned')]);
  });
  it('uses fixed API host, bounded timeout and rejects redirects', async () => {
    const fetch = mockFetch()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response({ id: 'new' }));
    global.fetch = fetch;
    await new CloudflareDnsProvider().apply(zone, 'id', [record]);
    for (const [url, options] of fetch.mock.calls) {
      expect(url).toMatch(
        /^https:\/\/api\.cloudflare\.com\/client\/v4\/zones\//,
      );
      expect(options?.redirect).toBe('error');
      expect(options?.signal).toBeInstanceOf(AbortSignal);
    }
    const encoded = fetch.mock.calls[2][1]?.body;
    if (typeof encoded !== 'string')
      throw new Error('Expected a JSON request body');
    const body: unknown = JSON.parse(encoded);
    expect(body).toMatchObject({
      proxied: false,
      comment: 'tyravex-domain:id',
      ttl: 300,
    });
  });

  it('removes a retired SRV by stored ID only when its ownership marker still matches', async () => {
    const fetch = mockFetch()
      .mockResolvedValueOnce(response({ name: 'example.com' }))
      .mockResolvedValueOnce(
        response([
          {
            id: 'current',
            type: 'A',
            name: record.name,
            content: record.content,
            comment: 'tyravex-domain:domain-1',
            proxied: false,
          },
        ]),
      )
      .mockResolvedValueOnce(
        response({ id: 'old-srv', comment: 'tyravex-domain:domain-1' }),
      )
      .mockResolvedValueOnce(response({ id: 'old-srv' }))
      .mockResolvedValueOnce(
        response({ id: 'foreign', comment: 'tyravex-domain:other' }),
      );
    global.fetch = fetch;
    await new CloudflareDnsProvider().apply(
      zone,
      'domain-1',
      [record],
      ['old-srv', 'foreign', '../invalid'],
    );
    expect(
      fetch.mock.calls
        .filter(
          (call: unknown[]) =>
            (call[1] as { method: string }).method === 'DELETE',
        )
        .map((call: unknown[]) => call[0]),
    ).toEqual([expect.stringContaining('/old-srv')]);
  });
  it('checks provider zone access without creating or deleting DNS records', async () => {
    const fetch = mockFetch().mockResolvedValue(
      response({ name: 'example.com' }),
    );
    global.fetch = fetch;
    await expect(new CloudflareDnsProvider().checkZone(zone)).resolves.toEqual({
      ready: true,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((fetch.mock.calls[0] as unknown[])[1]).toMatchObject({
      method: 'GET',
    });
  });
});
