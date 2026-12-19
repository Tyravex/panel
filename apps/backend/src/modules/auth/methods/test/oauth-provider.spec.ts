import type { PrismaService } from '@/prisma/prisma.service';
import { generateKeyPairSync } from 'node:crypto';
import { sign } from 'jsonwebtoken';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import {
  boundedOAuthFetch,
  createOAuthProvider,
} from '../providers/oauth-provider';
describe('reviewed OAuth adapter', () => {
  const previous = process.env.PANEL_SECURITY_KEY;
  beforeEach(() => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 7).toString('base64');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    if (previous === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = previous;
  });
  const server = {
    issuer: 'https://discord.com',
    authorization_endpoint: 'https://discord.com/oauth2/authorize',
    token_endpoint: 'https://discord.com/api/oauth2/token',
  };
  function provider() {
    const identity = jest.fn().mockResolvedValue({
      subject: '123456789',
      label: 'verified@example.test',
    });
    const row = {
      enabled: true,
      client_id: 'client',
      encrypted_secret: encryptSecuritySecret(
        'private-client-secret',
        'oauth-client:test',
      ),
      revision: 3,
    };
    return {
      identity,
      provider: createOAuthProvider(
        {
          $queryRaw: jest.fn().mockResolvedValue([row]),
        } as unknown as PrismaService,
        {
          id: 'test',
          schema: 'plugin_test_auth',
          name: 'Test',
          server,
          scopes: 'identify email',
          oidc: false,
          identity,
        },
      ),
    };
  }
  const input = {
    state: 'state-proof',
    verifier: 'a'.repeat(43),
    nonce: 'nonce',
    redirectUri: 'https://panel.example.test/api/callback',
    code: 'code',
  };
  it('generates a pinned authorization URL with PKCE and state', async () => {
    const { provider: p } = provider();
    const url = new URL(await p.authorize(input));
    expect(url.origin).toBe('https://discord.com');
    expect(url.searchParams.get('state')).toBe(input.state);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toHaveLength(43);
    expect(url.searchParams.get('client_secret')).toBeNull();
  });
  it('runs a real library token exchange before projecting the provider identity', async () => {
    const { provider: p, identity } = provider();
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'ephemeral-token',
          token_type: 'Bearer',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    expect(await p.verify(input)).toEqual({
      subject: '123456789',
      label: 'verified@example.test',
    });
    expect(identity).toHaveBeenCalledWith('ephemeral-token');
    const options = fetch.mock.calls[0][1];
    expect(options?.redirect).toBe('error');
    expect(options?.body).toBeInstanceOf(URLSearchParams);
    expect((options?.body as URLSearchParams).has('code_verifier')).toBe(true);
  });
  it('never exposes provider errors or token endpoint content', async () => {
    const { provider: p, identity } = provider();
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'invalid_grant',
          error_description: 'private-secret',
        }),
        { status: 400, headers: { 'content-type': 'application/json' } },
      ),
    );
    await expect(p.verify(input)).rejects.toThrow(
      'LOGIN_PROVIDER_VERIFICATION_FAILED',
    );
    expect(identity).not.toHaveBeenCalled();
  });
  it('rejects a foreign authorization-response issuer before exchanging the code', async () => {
    const { provider: p } = provider();
    const fetch = jest.spyOn(globalThis, 'fetch');
    await expect(
      p.verify({ ...input, issuer: 'https://untrusted.invalid' }),
    ).rejects.toThrow('LOGIN_PROVIDER_VERIFICATION_FAILED');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('returns only secret readiness when configuration is read', async () => {
    const { provider: p } = provider();
    expect(JSON.stringify(await p.configuration())).not.toContain(
      'private-client-secret',
    );
  });
  it.each([
    'http://discord.com/token',
    'https://127.0.0.1/secret',
    'https://discord.com.attacker.test/token',
  ])('rejects an unreviewed endpoint %s', async (url) => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    await expect(boundedOAuthFetch(url)).rejects.toThrow(
      'OAUTH_ENDPOINT_REJECTED',
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it('caps response bytes before protocol parsing', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('x'.repeat(131073)));
    await expect(
      boundedOAuthFetch('https://discord.com/api/oauth2/token'),
    ).rejects.toThrow('OAUTH_RESPONSE_TOO_LARGE');
  });
  it.each([
    'valid',
    'wrong-nonce',
    'wrong-audience',
    'wrong-signature',
  ] as const)(
    'verifies the actual OIDC signature and claims (%s)',
    async (mode) => {
      const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
      const signingKey =
        mode === 'wrong-signature'
          ? generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
          : pair.privateKey;
      const token = sign(
        {
          iss: 'https://accounts.google.com',
          aud: mode === 'wrong-audience' ? 'other-client' : 'client',
          sub: 'google-subject',
          nonce: mode === 'wrong-nonce' ? 'other-nonce' : input.nonce,
          email: 'verified@example.test',
          email_verified: true,
        },
        signingKey,
        { algorithm: 'RS256', keyid: 'fixture', expiresIn: 60 },
      );
      const row = {
        enabled: true,
        client_id: 'client',
        encrypted_secret: encryptSecuritySecret(
          'private-client-secret',
          'oauth-client:test',
        ),
        revision: 1,
      };
      const p = createOAuthProvider(
        {
          $queryRaw: jest.fn().mockResolvedValue([row]),
        } as unknown as PrismaService,
        {
          id: 'test',
          schema: 'plugin_test_auth',
          name: 'Google',
          server: {
            issuer: 'https://accounts.google.com',
            authorization_endpoint:
              'https://accounts.google.com/o/oauth2/v2/auth',
            token_endpoint: 'https://oauth2.googleapis.com/token',
            jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
          },
          scopes: 'openid email profile',
          oidc: true,
        },
      );
      jest.spyOn(globalThis, 'fetch').mockImplementation((url) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              (url instanceof Request ? url.url : url.toString()).includes(
                '/certs',
              )
                ? {
                    keys: [
                      {
                        ...pair.publicKey.export({ format: 'jwk' }),
                        kid: 'fixture',
                        alg: 'RS256',
                        use: 'sig',
                      },
                    ],
                  }
                : {
                    access_token: 'ephemeral',
                    token_type: 'Bearer',
                    id_token: token,
                  },
            ),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        ),
      );
      if (mode === 'valid')
        expect(await p.verify(input)).toEqual({
          subject: 'google-subject',
          label: 'verified@example.test',
        });
      else
        await expect(p.verify(input)).rejects.toThrow(
          'LOGIN_PROVIDER_VERIFICATION_FAILED',
        );
    },
  );
});
