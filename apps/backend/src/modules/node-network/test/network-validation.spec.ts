import {
  addressScope,
  connectionAddress,
  connectionHost,
  poolInput,
} from '../network-validation';
import { publicIp, hostname } from '@/modules/domains/policy/domain-validation';
describe('local connection addresses remain separate from public DNS', () => {
  it.each([
    'localhost',
    '127.0.0.1',
    '192.168.1.15',
    '10.0.0.5',
    '::1',
    'node.local',
    'mc.example.com',
  ])('accepts a connection-only host %s', (host) =>
    expect(connectionHost(host)).toBe(host),
  );
  it.each([
    'http://localhost',
    'localhost:25565',
    'node/path',
    'x y',
    'host?query',
  ])('rejects a non-host value %s', (host) =>
    expect(() => connectionHost(host)).toThrow(),
  );
  it('normalizes bracketed IPv6 and formats addresses without ambiguity', () => {
    expect(connectionHost('[::1]')).toBe('::1');
    expect(connectionAddress('::1', 25565)).toBe('[::1]:25565');
    expect(connectionAddress('localhost', 25565)).toBe('localhost:25565');
  });
  it('identifies connection scope', () => {
    expect(addressScope('127.0.0.1')).toBe('LOCAL');
    expect(addressScope('192.168.1.15')).toBe('LAN');
    expect(addressScope('node.local')).toBe('LAN');
    expect(addressScope('1.1.1.1')).toBe('PUBLIC');
  });
  it('still rejects loopback and private addresses for public DNS', () => {
    expect(() => hostname('localhost')).toThrow();
    expect(() => publicIp('127.0.0.1', 4)).toThrow();
    expect(() => publicIp('192.168.1.1', 4)).toThrow();
  });
  it('bounds pool size, order and protocols', () => {
    expect(
      poolInput({
        startPort: 25565,
        endPort: 25575,
        protocol: 'tcp',
        label: 'Minecraft',
        isEnabled: true,
      }),
    ).toMatchObject({ startPort: 25565, endPort: 25575 });
    for (const value of [
      { startPort: 1000, endPort: 1001, protocol: 'tcp' },
      { startPort: 25575, endPort: 25565, protocol: 'tcp' },
      { startPort: 20000, endPort: 22000, protocol: 'tcp' },
      { startPort: 25565, endPort: 25575, protocol: 'sctp' },
    ])
      expect(() =>
        poolInput({ ...value, label: '', isEnabled: true }),
      ).toThrow();
  });
});
