import { MINECRAFT_NETWORK, VALHEIM_NETWORK } from '@shared/types';
import { desiredRecords } from '../dns/domain-records';
import { zoneAllowsEgg } from '../policy/domain-network';
import { validateEggNetwork } from '@/modules/eggs/network/egg-network.validator';

describe('declarative Egg DNS and availability rules', () => {
  it('preserves unrestricted zones and restricts only explicit Egg lists', () => {
    expect(zoneAllowsEgg({ allowedEggKeys: [] }, 'bot')).toBe(true);
    expect(zoneAllowsEgg({ allowedEggKeys: ['minecraft'] }, 'bot')).toBe(false);
    expect(zoneAllowsEgg({ allowedEggKeys: ['minecraft'] }, 'minecraft')).toBe(
      true,
    );
    expect(zoneAllowsEgg({ allowedEggKeys: ['minecraft'] }, null)).toBe(false);
  });
  it('uses the declared SRV service and protocol and keeps Valheim as address plus port', () => {
    const endpoint = { ipv4: '1.1.1.1', ipv6: null };
    expect(
      desiredRecords('game.example.com', endpoint, 25580, MINECRAFT_NETWORK),
    ).toContainEqual(
      expect.objectContaining({
        type: 'SRV',
        name: '_minecraft._tcp.game.example.com',
        port: 25580,
      }),
    );
    expect(
      desiredRecords('game.example.com', endpoint, 2460, VALHEIM_NETWORK).map(
        (row) => row.type,
      ),
    ).toEqual(['A']);
    expect(
      desiredRecords('game.example.com', null, 2460, VALHEIM_NETWORK),
    ).toEqual([]);
    expect(
      desiredRecords('game.example.com', endpoint, 2460, {
        ...VALHEIM_NETWORK,
        dns: { mode: 'srv', service: 'custom-game' },
      }),
    ).toContainEqual(
      expect.objectContaining({ name: '_custom-game._udp.game.example.com' }),
    );
  });
  it.each([
    { ...MINECRAFT_NETWORK, mode: 'optional' },
    { ...MINECRAFT_NETWORK, ports: [] },
    {
      ...VALHEIM_NETWORK,
      ports: [VALHEIM_NETWORK.ports[0], VALHEIM_NETWORK.ports[0]],
    },
    { ...MINECRAFT_NETWORK, dns: { mode: 'srv', service: '../invalid' } },
    {
      ...MINECRAFT_NETWORK,
      ports: [{ ...MINECRAFT_NETWORK.ports[0], hostOffset: 1 }],
    },
  ])('rejects ambiguous or unsupported game requirements', (value) => {
    expect(() => validateEggNetwork(value, 'server')).toThrow(
      'INVALID_EGG_NETWORK',
    );
  });
});
