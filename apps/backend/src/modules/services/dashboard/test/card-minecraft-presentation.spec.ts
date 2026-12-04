import {
  cardPlayers,
  cardPlayersForProcess,
  cardServerIcon,
  optionalCardRead,
} from '../card-minecraft-presentation';

describe('card Minecraft presentation', () => {
  const reading = () => ({
    state: 'online',
    online: 3,
    max: 20,
    measuredAt: new Date().toISOString(),
  });
  it('retains measured counts and accepts zero only from a valid reading', () => {
    expect(cardPlayers(reading())).toMatchObject({ online: 3, max: 20 });
    expect(
      cardPlayers({ ...reading(), state: 'stopped', online: 0 }),
    ).toMatchObject({ state: 'stopped', online: 0 });
    expect(
      cardPlayers({ ...reading(), state: 'stopped', online: 0, max: null }),
    ).toMatchObject({ state: 'stopped', online: 0, max: null });
    expect(cardPlayers({ ...reading(), max: null })).toBeNull();
    expect(
      cardPlayers({ ...reading(), state: 'unavailable', online: 0 }),
    ).toBeNull();
    expect(
      cardPlayers({ ...reading(), state: 'stopped', online: 3 }),
    ).toBeNull();
  });
  it('prefers the fresh owned process observation over mismatched optional counts', () => {
    const observed = new Date(Date.now() + 1000).toISOString();
    expect(
      cardPlayersForProcess(cardPlayers(reading()), false, observed),
    ).toMatchObject({
      state: 'stopped',
      online: 0,
      max: 20,
      measuredAt: observed,
    });
    expect(cardPlayersForProcess(null, false, observed)).toMatchObject({
      state: 'stopped',
      online: 0,
      max: null,
    });
    expect(
      cardPlayersForProcess(
        { ...reading(), state: 'stopped', online: 0 },
        true,
        observed,
      ),
    ).toBeNull();
  });
  it('retains newer online player data over older stopped telemetry', () => {
    const players = cardPlayers(reading());
    expect(
      cardPlayersForProcess(
        players,
        false,
        new Date(Date.now() - 5000).toISOString(),
      ),
    ).toEqual(players);
  });
  it('retains newer stopped player data over older running telemetry', () => {
    const players = cardPlayers({ ...reading(), state: 'stopped', online: 0 });
    expect(
      cardPlayersForProcess(
        players,
        true,
        new Date(Date.now() - 5000).toISOString(),
      ),
    ).toEqual(players);
  });
  it.each([
    { online: -1 },
    { max: Infinity },
    { online: 2.5 },
    { measuredAt: 'invalid' },
    { measuredAt: new Date(Date.now() - 30000).toISOString() },
    { measuredAt: new Date(Date.now() + 60000).toISOString() },
  ])('rejects invalid or expired player data %j', (fields) => {
    expect(cardPlayers({ ...reading(), ...fields })).toBeNull();
  });
  it('allows only bounded 64x64 PNG data and excludes unrelated agent fields', () => {
    const bytes = Buffer.alloc(24);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
    bytes.writeUInt32BE(64, 16);
    bytes.writeUInt32BE(64, 20);
    const contentBase64 = bytes.toString('base64'),
      revision = 'a'.repeat(64);
    expect(
      cardServerIcon({ contentBase64, revision, token: 'secret' }),
    ).toEqual({ contentBase64, revision });
    expect(cardServerIcon({ contentBase64: 'PHN2Zz4=', revision })).toBeNull();
    expect(
      cardServerIcon({ contentBase64: 'a'.repeat(180001), revision }),
    ).toBeNull();
    bytes.writeUInt32BE(1024, 16);
    expect(
      cardServerIcon({ contentBase64: bytes.toString('base64'), revision }),
    ).toBeNull();
  });
  it('returns unavailable optional data after the deadline without replaying the read', async () => {
    jest.useFakeTimers();
    const work = jest.fn(() => new Promise<null>(() => {}));
    try {
      const pending = optionalCardRead(work(), null);
      await jest.advanceTimersByTimeAsync(1501);
      expect(await pending).toBeNull();
      expect(work).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
