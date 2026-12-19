import type { Request, Response } from 'express';
import {
  assertMethodOrigin,
  browserBinding,
  methodCallback,
  methodName,
  methodOrigin,
} from '../method-policy';
describe('login method deployment and browser boundaries', () => {
  const previous = {
    url: process.env.PANEL_PUBLIC_URL,
    api: process.env.PANEL_AUTH_CALLBACK_URL,
    mode: process.env.NODE_ENV,
  };
  beforeEach(() => {
    process.env.PANEL_PUBLIC_URL = 'https://panel.example.test';
    process.env.NODE_ENV = 'test';
    delete process.env.PANEL_AUTH_CALLBACK_URL;
  });
  afterAll(() => {
    for (const [key, value] of Object.entries({
      PANEL_PUBLIC_URL: previous.url,
      PANEL_AUTH_CALLBACK_URL: previous.api,
      NODE_ENV: previous.mode,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  it('pins WebAuthn origin and RP ID to operator configuration', () => {
    expect(methodOrigin()).toEqual({
      origin: 'https://panel.example.test',
      rpId: 'panel.example.test',
    });
    expect(methodCallback('tyravex.auth-google')).toBe(
      'https://panel.example.test/api/auth/methods/providers/tyravex.auth-google/callback',
    );
  });
  it.each([
    'http://public.example.test',
    'https://user:password@panel.example.test',
    'invalid',
  ])('rejects unsafe public configuration %s', (url) => {
    process.env.PANEL_PUBLIC_URL = url;
    expect(() => methodOrigin()).toThrow('LOGIN_METHOD_ORIGIN_REQUIRED');
  });
  it('supports a separate explicitly configured public API prefix', () => {
    process.env.PANEL_AUTH_CALLBACK_URL = 'https://api.example.test/v1';
    expect(methodCallback('provider')).toBe(
      'https://api.example.test/v1/auth/methods/providers/provider/callback',
    );
  });
  it.each([
    'https://api.example.test/path?redirect=x',
    'http://external.example.test',
    'https://user:secret@api.example.test',
  ])('rejects unsafe callback base %s', (url) => {
    process.env.PANEL_AUTH_CALLBACK_URL = url;
    expect(() => methodCallback('p')).toThrow();
  });
  it('rejects missing or foreign browser origins regardless of Host headers', () => {
    for (const origin of [undefined, 'https://attacker.example.test'])
      expect(() =>
        assertMethodOrigin({ get: () => origin } as unknown as Request),
      ).toThrow('LOGIN_METHOD_ORIGIN_MISMATCH');
    expect(() =>
      assertMethodOrigin({
        get: () => methodOrigin().origin,
      } as unknown as Request),
    ).not.toThrow();
  });
  it('issues an HTTP-only browser binding and refuses missing verification bindings', () => {
    const cookie = jest.fn();
    const request = { cookies: {} } as Request;
    const token = browserBinding(request, { cookie } as unknown as Response);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie).toHaveBeenCalledWith(
      'tyravex_login_binding',
      token,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(() => browserBinding(request)).toThrow('LOGIN_METHOD_EXPIRED');
    expect(
      browserBinding({
        cookies: { tyravex_login_binding: token },
      } as unknown as Request),
    ).toBe(token);
    cookie.mockClear();
    expect(
      browserBinding(
        { cookies: { tyravex_login_binding: token } } as unknown as Request,
        { cookie } as unknown as Response,
      ),
    ).toBe(token);
    expect(cookie).toHaveBeenCalledWith(
      'tyravex_login_binding',
      token,
      expect.objectContaining({ maxAge: 600000 }),
    );
  });
  it.each(['', 'a'.repeat(65), 'line\nbreak'])(
    'rejects unusable credential names',
    (name) =>
      expect(() => methodName(name)).toThrow('LOGIN_METHOD_NAME_INVALID'),
  );
});
