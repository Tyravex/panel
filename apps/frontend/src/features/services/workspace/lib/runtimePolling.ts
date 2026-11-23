import { isAxiosError } from "axios";

export function runtimePollInterval(
  key: string,
  running: boolean | undefined,
  failures: number,
  error: unknown,
): number | false {
  if (
    isAxiosError(error) &&
    [401, 403, 404].includes(error.response?.status ?? 0)
  )
    return false;
  const base =
    failures > 0
      ? Math.min(60000, 15000 * 2 ** Math.min(failures - 1, 2))
      : running === false
        ? 20000
        : 10000;
  // A stable offset spreads polling across services without a timer per observer.
  let hash = 0;
  for (const character of key)
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
  return Math.round(base * (0.9 + (Math.abs(hash) % 201) / 1000));
}
