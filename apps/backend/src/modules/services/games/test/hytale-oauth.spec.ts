import {
  HytaleOAuthClient,
  checkedHytaleTokens,
} from '../hytale/hytale-oauth.client';

describe('Hytale device authorization provider boundary', () => {
  const original = global.fetch;
  let fetchMock: jest.MockedFunction<typeof fetch>;
  beforeEach(() => {
    fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    global.fetch = fetchMock;
  });
  afterEach(() => {
    global.fetch = original;
  });
  const device = {
    device_code: 'private-device-code',
    user_code: 'TEST-CODE',
    verification_uri: 'https://accounts.hytale.com/device',
    expires_in: 300,
    interval: 1,
  };
  it.each(['download', 'server'] as const)(
    'uses the fixed provider and separate %s client with a minimum poll interval',
    async (purpose) => {
      fetchMock.mockResolvedValue(new Response(JSON.stringify(device)));
      const result = await new HytaleOAuthClient().begin(purpose);
      expect(result.interval).toBe(5);
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe('https://oauth.accounts.hytale.com/oauth2/device/auth');
      expect(options?.redirect).toBe('error');
      if (!(options?.body instanceof URLSearchParams))
        throw new Error('Expected URL-encoded OAuth request');
      expect(options.body.get('client_id')).toBe(
        purpose === 'download' ? 'hytale-downloader' : 'hytale-server',
      );
    },
  );
  it.each([
    'https://evil.invalid/device',
    'http://accounts.hytale.com/device',
    'https://accounts.hytale.com@evil.invalid/device',
  ])('rejects untrusted verification URL %s', async (uri) => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ...device, verification_uri: uri })),
    );
    await expect(new HytaleOAuthClient().begin('server')).rejects.toThrow(
      'HYTALE_PROVIDER_INVALID',
    );
  });
  it('rejects oversized responses and never reflects provider content', async () => {
    fetchMock.mockResolvedValue(
      new Response('secret-provider-body'.repeat(10000)),
    );
    await expect(new HytaleOAuthClient().begin('server')).rejects.toThrow(
      'HYTALE_PROVIDER_INVALID',
    );
  });
  it('preserves pending and slowdown without treating them as successful authentication', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'slow_down' }), { status: 400 }),
    );
    await expect(
      new HytaleOAuthClient().poll('server', 'private-device-code'),
    ).resolves.toEqual({ error: 'slow_down' });
  });
  it('maps rejected credentials to safe reauthorization advice', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'private-diagnostic' }), {
        status: 401,
      }),
    );
    await expect(
      new HytaleOAuthClient().refresh('server', 'private-refresh'),
    ).rejects.toThrow('HYTALE_REAUTHORIZE_REQUIRED');
  });
  it.each([
    { access_token: 'a', refresh_token: 'r', expires_in: -1 },
    { access_token: 'a\nheader', refresh_token: 'r', expires_in: 3600 },
    { access_token: 'a', expires_in: 3600 },
  ])('rejects incomplete or unsafe credentials %j', (invalid) => {
    expect(() => checkedHytaleTokens(invalid)).toThrow(
      'HYTALE_PROVIDER_INVALID',
    );
  });
});
