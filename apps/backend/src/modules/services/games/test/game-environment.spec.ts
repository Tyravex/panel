import { validateGameEnvironment } from '../game-environment';
import {
  resolveEggNetwork,
  SEVEN_DAYS_NETWORK,
  HYTALE_NETWORK,
} from '@shared/types';

describe('Dedicated game configuration', () => {
  const values = {
    SDTD_SERVER_NAME: 'Friends <&>',
    SDTD_GAME_NAME: 'friends_save',
    SDTD_WORLD: 'Navezgane',
    SDTD_MAX_PLAYERS: '8',
    SDTD_BRANCH: 'public',
    SDTD_PLATFORM: 'epic',
    SDTD_PASSWORD: 'private-value',
  };
  it('accepts a supported Steam configuration and both Hytale channels', () => {
    expect(() =>
      validateGameEnvironment('7-days-to-die', values),
    ).not.toThrow();
    for (const HYTALE_PATCHLINE of ['release', 'pre-release'])
      expect(() =>
        validateGameEnvironment('hytale', { HYTALE_PATCHLINE }),
      ).not.toThrow();
  });
  it.each([
    { SDTD_GAME_NAME: '../world' },
    { SDTD_WORLD: '../../world' },
    { SDTD_MAX_PLAYERS: '65' },
    { SDTD_MAX_PLAYERS: '0' },
    { SDTD_BRANCH: 'public +quit' },
    { SDTD_PLATFORM: 'steam-only -inject' },
    { SDTD_PASSWORD: 'value\nINJECT=x' },
  ])('rejects unsafe configuration %j', (changes) => {
    expect(() =>
      validateGameEnvironment('7-days-to-die', { ...values, ...changes }),
    ).toThrow('SEVEN_DAYS_CONFIGURATION_INVALID');
  });
  it('keeps QUIC and Steam port groups distinct from Valheim', () => {
    expect(
      resolveEggNetwork({ catalog: { install: { mode: 'hytale' } } } as never),
    ).toEqual(HYTALE_NETWORK);
    expect(
      resolveEggNetwork({
        catalog: {
          install: { mode: 'steamcmd' },
          startup: { mode: '7-days-to-die' },
        },
      } as never),
    ).toEqual(SEVEN_DAYS_NETWORK);
    expect(
      SEVEN_DAYS_NETWORK.ports.map((p) => [p.protocol, p.containerPort]),
    ).toEqual([
      ['tcp', 26900],
      ['udp', 26900],
      ['udp', 26901],
      ['udp', 26902],
      ['udp', 26903],
    ]);
  });
});
