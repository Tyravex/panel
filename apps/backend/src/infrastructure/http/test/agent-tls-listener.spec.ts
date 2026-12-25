import { createAgentTlsListener } from '../agent-tls-listener';

describe('Optional Agent HTTPS listener', () => {
  const handler = () => {};
  it('leaves the existing HTTP setup intact when unconfigured', () => {
    expect(createAgentTlsListener(handler, {})).toBeNull();
  });
  it('refuses partial TLS configuration', () => {
    expect(() =>
      createAgentTlsListener(handler, { AGENT_TLS_CERT_FILE: 'missing.pem' }),
    ).toThrow('both');
  });
  it.each(['0', '65536', '8443junk'])(
    'rejects invalid TLS port %s before opening files',
    (port) => {
      expect(() =>
        createAgentTlsListener(handler, {
          AGENT_TLS_CERT_FILE: 'cert',
          AGENT_TLS_KEY_FILE: 'key',
          AGENT_TLS_PORT: port,
        }),
      ).toThrow('address');
    },
  );
  it('requires an explicit IP bind address', () => {
    expect(() =>
      createAgentTlsListener(handler, {
        AGENT_TLS_CERT_FILE: 'cert',
        AGENT_TLS_KEY_FILE: 'key',
        AGENT_TLS_HOST: 'public.example.com',
      }),
    ).toThrow('address');
  });
});
