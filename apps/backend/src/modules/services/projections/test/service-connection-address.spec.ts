import { serviceConnectionAddress } from '../service-connection-address';
describe('Service card connection addresses', () => {
  const service = {
    nodeId: 'node',
    node: { connectionHost: '192.0.2.4', domainEndpoint: null },
    portAllocation: { nodeId: 'node', hostPort: 25570 },
  };
  it('formats IPv4 and IPv6 allocations and ignores reservations on another node', () => {
    expect(serviceConnectionAddress(service)).toBe('192.0.2.4:25570');
    expect(
      serviceConnectionAddress({
        ...service,
        node: { connectionHost: '2001:db8::1', domainEndpoint: null },
      }),
    ).toBe('[2001:db8::1]:25570');
    expect(
      serviceConnectionAddress({
        ...service,
        portAllocation: { nodeId: 'old-node', hostPort: 25570 },
      }),
    ).toBeNull();
  });
  it('prefers the verified primary domain and respects Minecraft SRV addressing', () => {
    expect(
      serviceConnectionAddress({
        ...service,
        domains: [{ hostname: 'play.example.net' }],
      }),
    ).toBe('play.example.net:25570');
    expect(
      serviceConnectionAddress({
        ...service,
        domains: [{ hostname: 'play.example.net' }],
        minecraftConfiguration: { serviceId: 'service' },
      }),
    ).toBe('play.example.net');
  });
  it('does not invent an incoming address for services without an allocation', () =>
    expect(
      serviceConnectionAddress({ nodeId: 'node', node: service.node }),
    ).toBeNull());
});
