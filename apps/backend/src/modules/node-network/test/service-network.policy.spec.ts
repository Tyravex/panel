import {
  MINECRAFT_NETWORK,
  VALHEIM_NETWORK,
  resolveEggNetwork,
} from '@shared/types';
import { networkBlockers, networkBindings } from '../service-network.policy';
import { inspectPublication } from '../port-publication';
import { isServicePortBindings as validateServiceNetwork } from '@/modules/nodes/protocol/service-network-bindings';

describe('Egg network requirements and agent evidence', () => {
  const primary = { nodeId: 'node', protocol: 'udp', hostPort: 2460 };
  const query = { ...primary, hostPort: 2461, label: 'valheim-query' };
  it('requires both address and complete game group but does not require a domain', () => {
    expect(networkBlockers(VALHEIM_NETWORK, null, null, [], 'node')).toEqual([
      'NETWORK_ADDRESS_REQUIRED',
      'NETWORK_PORT_GROUP_REQUIRED',
    ]);
    expect(
      networkBlockers(VALHEIM_NETWORK, 'localhost', primary, [query], 'node'),
    ).toEqual([]);
    expect(networkBindings(VALHEIM_NETWORK, primary, [query], 'node')).toEqual([
      { name: 'game', protocol: 'udp', containerPort: 2456, hostPort: 2460 },
      {
        name: 'valheim-query',
        protocol: 'udp',
        containerPort: 2457,
        hostPort: 2461,
      },
    ]);
  });
  it.each([
    { ...query, nodeId: 'foreign' },
    { ...query, protocol: 'tcp' },
    { ...query, hostPort: 2462 },
    { ...query, label: 'manual' },
  ])(
    'does not treat an unrelated reservation as a complete group',
    (reservation) => {
      expect(
        networkBlockers(
          VALHEIM_NETWORK,
          '127.0.0.1',
          primary,
          [reservation],
          'node',
        ),
      ).toEqual(['NETWORK_PORT_GROUP_REQUIRED']);
    },
  );
  it('allows outbound-only bots and validates incoming ports only when enabled', () => {
    const bot = resolveEggNetwork({
      category: 'bot',
      runtime: { type: 'nodejs' },
    } as never);
    expect(bot.mode).toBe('optional');
    expect(networkBlockers(bot, null, null, [], 'node')).toEqual([]);
    expect(
      networkBlockers(bot, null, { ...primary, protocol: 'tcp' }, [], 'node'),
    ).toEqual(['NETWORK_ADDRESS_REQUIRED']);
    expect(
      networkBlockers(MINECRAFT_NETWORK, 'localhost', primary, [], 'node'),
    ).toEqual(['NETWORK_PORT_GROUP_REQUIRED']);
  });
  it('does not equate a reservation, malformed metrics, or an unverified reply with publication', () => {
    const bindings = networkBindings(VALHEIM_NETWORK, primary, [query], 'node');
    expect(inspectPublication(bindings).map((row) => row.publication)).toEqual([
      'UNKNOWN',
      'UNKNOWN',
    ]);
    expect(
      inspectPublication(bindings, {
        portsVerified: true,
        publishedPorts: [bindings[0]],
      }).map((row) => row.publication),
    ).toEqual(['CONFIRMED', 'MISMATCH']);
    expect(
      inspectPublication(bindings, {
        portsVerified: true,
        publishedPorts: [{ ...bindings[0], hostPort: -1 }],
      })[0].publication,
    ).toBe('UNKNOWN');
    expect(
      inspectPublication(bindings, {
        portsVerified: false,
        publishedPorts: bindings,
      })[0].publication,
    ).toBe('UNKNOWN');
  });
  it('rejects duplicate or privileged optional mappings at the protocol boundary', () => {
    const binding = {
      name: 'http',
      protocol: 'tcp',
      hostPort: 3000,
      containerPort: 8000,
    };
    expect(validateServiceNetwork([binding])).toBe(true);
    expect(validateServiceNetwork([binding, binding])).toBe(false);
    expect(validateServiceNetwork([{ ...binding, hostPort: 80 }])).toBe(false);
    expect(validateServiceNetwork([{ ...binding, injected: true }])).toBe(
      false,
    );
  });
});
