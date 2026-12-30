import {
  advertisedImpostorAddress,
  selectAdvertisedImpostorIPv4,
} from '../impostor-public-address';
describe('Impostor administrator-owned public address', () => {
  it('prefers the selected IPv4 and never resolves unverified DNS', () => {
    expect(selectAdvertisedImpostorIPv4(['192.0.2.31', 'other.invalid'])).toBe(
      '192.0.2.31',
    );
    for (const candidate of [
      '',
      '0.0.0.0',
      '224.0.0.1',
      '255.255.255.255',
      '::1',
      'host.invalid',
      '192.0.2.31:1',
    ])
      expect(() => selectAdvertisedImpostorIPv4([candidate])).toThrow(
        'NETWORK_ADVERTISED_IPV4_REQUIRED',
      );
  });
  it('does not silently use another node endpoint for an explicit address', async () => {
    const tx = {
      servicePortAllocation: {
        findUnique: jest.fn().mockResolvedValue({
          addressId: 'chosen',
          address: { host: 'game.invalid', ipv4: null },
        }),
      },
      nodeDomainEndpoint: { findUnique: jest.fn() },
    };
    await expect(
      advertisedImpostorAddress(tx as never, 'service', 'node'),
    ).rejects.toThrow('NETWORK_ADVERTISED_IPV4_REQUIRED');
    expect(tx.nodeDomainEndpoint.findUnique).not.toHaveBeenCalled();
  });
});
