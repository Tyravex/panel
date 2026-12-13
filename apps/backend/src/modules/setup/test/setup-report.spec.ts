import { setupDeployment } from '../setup-report';
import { setupPreferences } from '../setup-preferences';

describe('setup report and preference boundaries', () => {
  it('reports only an explicit safe deployment allowlist', () => {
    const result = setupDeployment({
      TYRAVEX_INSTALLATION_MODE: 'advanced',
      TYRAVEX_PROXY_MODE: 'external',
      TYRAVEX_HTTP_PORT: '8081',
      DATABASE_URL: 'postgresql://private:password@private/db',
      JWT_SECRET: 'private-key',
    });
    expect(result).toEqual({
      installationMode: 'advanced',
      proxyMode: 'external',
      proxyHttpPort: 8081,
    });
    expect(JSON.stringify(result)).not.toMatch(/password|private/);
  });
  it.each([
    { TYRAVEX_HTTP_PORT: '0' },
    { TYRAVEX_HTTP_PORT: '65536' },
    { TYRAVEX_PROXY_MODE: 'wildcard' },
    { TYRAVEX_INSTALLATION_MODE: 'basic', TYRAVEX_PROXY_MODE: 'external' },
  ])('rejects invalid deployment configuration %j', (env) => {
    expect(() => setupDeployment(env)).toThrow('SETUP_DEPLOYMENT_INVALID');
  });
  it('starts optional features disabled and does not accept a URL or role injection as a selection', () => {
    expect(setupPreferences()).toEqual({
      plugins: [],
      eggs: [],
      smtp: false,
      mfa: false,
      officialAddons: false,
    });
    expect(() =>
      setupPreferences({
        plugins: ['https://untrusted.example/plugin'],
        eggs: [],
        smtp: false,
        mfa: false,
      }),
    ).toThrow();
    expect(() =>
      setupPreferences({
        plugins: [],
        eggs: [],
        smtp: false,
        mfa: false,
        role: 'Owner',
      }),
    ).toThrow();
  });
});
