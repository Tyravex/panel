import {
  addressInput,
  bindsConflict,
  normalizeBindIp,
  selectNodeAddress,
} from '../address-policy';
import { serviceDnsEndpoint } from '../service-address';
import { isOptionalHostIp } from '@/modules/nodes/protocol/service-network-bindings';
import { inspectPublication } from '../../port-publication';
import { createHash } from 'node:crypto';
import { lockAddressDomains } from '../address-domain-lock';

describe('address identity and Docker bind scope', () => {
  it('canonicalizes IPv6 and preserves the legacy wildcard', () => {
    expect(normalizeBindIp('2001:0db8:0000::1')).toBe('2001:db8::1');
    expect(normalizeBindIp('')).toBe('0.0.0.0');
    expect(normalizeBindIp('127.0.0.1')).toBe('127.0.0.1');
  });
  it.each([
    '::',
    '0:0:0:0:0:0:0:0',
    '::ffff:127.0.0.1',
    'localhost',
    '192.168.1.2:25565',
    'fe80::1%eth0',
    '--network=host',
  ])('rejects ambiguous bind input %s', (value) => {
    expect(() => normalizeBindIp(value)).toThrow('NETWORK_INVALID_BIND_IP');
  });
  it('allows port reuse only on distinct concrete interfaces', () => {
    expect(bindsConflict('192.0.2.1', '192.0.2.2')).toBe(false);
    expect(bindsConflict('192.0.2.1', '192.0.2.1')).toBe(true);
    expect(bindsConflict('0.0.0.0', '192.0.2.1')).toBe(true);
    expect(bindsConflict('2001:db8::1', '0.0.0.0')).toBe(true);
  });
  it('separates the client host from the bind IP and does not allow a disabled default', () => {
    const input = {
      name: 'Games',
      host: 'games.example.com',
      alias: null,
      bindIp: '192.168.1.10',
      ipv4: null,
      ipv6: null,
      isEnabled: true,
      isDefault: true,
    };
    expect(addressInput(input)).toMatchObject({
      host: 'games.example.com',
      bindIp: '192.168.1.10',
    });
    expect(() => addressInput({ ...input, isEnabled: false })).toThrow(
      'NETWORK_INVALID_ADDRESS',
    );
  });
  it('does not use an unrelated default DNS endpoint for a selected address', () => {
    expect(
      serviceDnsEndpoint({
        nodeId: 'node',
        node: { domainEndpoint: { ipv4: '8.8.8.8' } },
        portAllocation: {
          nodeId: 'node',
          addressId: 'selected',
          address: {
            host: '192.168.1.10',
            alias: null,
            ipv4: null,
            ipv6: null,
          },
        },
      }),
    ).toBeNull();
  });
  it('rejects a foreign address and preserves a disabled retained address', async () => {
    const tx = {
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    await expect(
      selectNodeAddress(tx as never, 'node', 'foreign'),
    ).rejects.toThrow('NETWORK_ADDRESS_UNAVAILABLE');
    tx.nodeAddress.findFirst.mockResolvedValue({ id: 'old', isEnabled: false });
    await expect(
      selectNodeAddress(tx as never, 'node', undefined, 'old'),
    ).resolves.toMatchObject({ id: 'old' });
    await expect(selectNodeAddress(tx as never, 'node', 'old')).rejects.toThrow(
      'NETWORK_ADDRESS_UNAVAILABLE',
    );
  });
  it('accepts only concrete optional IPs in dispatch payloads', () => {
    expect(isOptionalHostIp(undefined)).toBe(true);
    expect(isOptionalHostIp('192.0.2.1')).toBe(true);
    expect(isOptionalHostIp('$(echo x)')).toBe(false);
    expect(isOptionalHostIp('0.0.0.0')).toBe(false);
    expect(isOptionalHostIp('0:0:0:0:0:0:0:0')).toBe(false);
    expect(isOptionalHostIp('fe80::1%eth0')).toBe(false);
  });
  it('refuses metadata changes while a domain worker or service operation owns a service lock', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      serviceDomain: { count: jest.fn().mockResolvedValue(0) },
    };
    await expect(lockAddressDomains(tx as never, ['service'])).rejects.toThrow(
      'NETWORK_CONFIGURATION_LOCKED',
    );
    expect(tx.serviceDomain.count).not.toHaveBeenCalled();
    tx.$queryRaw.mockResolvedValue([{ id: 'service' }]);
    tx.serviceDomain.count.mockResolvedValue(1);
    await expect(lockAddressDomains(tx as never, ['service'])).rejects.toThrow(
      'NETWORK_CONFIGURATION_LOCKED',
    );
  });
  it('never confirms a previous bind IP merely because its port matches', () => {
    const binding = {
      name: 'http',
      protocol: 'tcp' as const,
      containerPort: 3000,
      hostPort: 3800,
      hostIp: '192.168.1.2',
    };
    const port = {
      protocol: 'tcp',
      containerPort: 3000,
      hostPort: 3800,
      bindMatches: true,
      bindFingerprint: createHash('sha256').update('192.168.1.3').digest('hex'),
    };
    expect(
      inspectPublication([binding], {
        portsVerified: true,
        publishedPorts: [port],
      })[0].publication,
    ).toBe('MISMATCH');
    port.bindFingerprint = createHash('sha256')
      .update(binding.hostIp)
      .digest('hex');
    expect(
      inspectPublication([binding], {
        portsVerified: true,
        publishedPorts: [port],
      })[0].publication,
    ).toBe('CONFIRMED');
  });
});
