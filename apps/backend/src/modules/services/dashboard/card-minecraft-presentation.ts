import type { MinecraftPlayerStatus, MinecraftServerIcon } from '@shared/types';

export function cardPlayers(
  value: Record<string, unknown>,
): MinecraftPlayerStatus | null {
  const measuredAt =
    typeof value.measuredAt === 'string' ? Date.parse(value.measuredAt) : NaN;
  const count = (number: unknown): number is number =>
    typeof number === 'number' &&
    Number.isSafeInteger(number) &&
    number >= 0 &&
    number <= 1_000_000;
  if (
    !['online', 'stopped'].includes(String(value.state)) ||
    !count(value.online) ||
    !(count(value.max) || (value.state === 'stopped' && value.max === null)) ||
    !Number.isFinite(measuredAt) ||
    measuredAt > Date.now() + 5000 ||
    Date.now() - measuredAt >= 22000 ||
    (value.state === 'stopped' && value.online !== 0)
  )
    return null;
  return {
    state: value.state as 'online' | 'stopped',
    online: value.online,
    max: value.max as number | null,
    measuredAt: new Date(measuredAt).toISOString(),
  };
}

/** A fresh process observation takes precedence over a stale optional player snapshot. */
export function cardPlayersForProcess(
  players: MinecraftPlayerStatus | null,
  running: boolean | null,
  observedAt?: string | null,
): MinecraftPlayerStatus | null {
  const at = observedAt ? Date.parse(observedAt) : NaN;
  const current =
    Number.isFinite(at) && at <= Date.now() + 5000 && Date.now() - at < 12000;
  const playersAt = players ? Date.parse(players.measuredAt) : NaN;
  const recentPlayers =
    Number.isFinite(playersAt) &&
    playersAt <= Date.now() + 5000 &&
    Date.now() - playersAt < 22000
      ? players
      : null;
  // A later validated player observation must not be overwritten by older telemetry.
  if (!current || (recentPlayers && playersAt > at)) return recentPlayers;
  if (running === false)
    return {
      state: 'stopped',
      online: 0,
      max: recentPlayers?.max ?? null,
      measuredAt: new Date(at).toISOString(),
    };
  return running === true && recentPlayers?.state === 'stopped'
    ? null
    : recentPlayers;
}

export function cardServerIcon(
  value: Record<string, unknown>,
): MinecraftServerIcon | null {
  if (
    typeof value.contentBase64 !== 'string' ||
    !value.contentBase64 ||
    value.contentBase64.length > 180_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value.contentBase64) ||
    typeof value.revision !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.revision)
  )
    return null;
  const bytes = Buffer.from(value.contentBase64, 'base64');
  if (
    bytes.length < 24 ||
    !bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    bytes.readUInt32BE(16) !== 64 ||
    bytes.readUInt32BE(20) !== 64
  )
    return null;
  return { contentBase64: value.contentBase64, revision: value.revision };
}

/** Optional presentation reads must not delay or replace resource telemetry. */
export async function optionalCardRead<T>(
  work: Promise<T>,
  fallback: T,
  timeoutMs = 1500,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.catch(() => fallback),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), timeoutMs);
        timer.unref();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
