import { getCorsOrigins } from '@/cors-origins';

/** Use the HTTP origin allowlist at handshake time, including non-default deployment URLs. */
export function notificationSocketOrigin(
  origin: string | undefined,
  callback: (error: Error | null, allowed: boolean) => void,
) {
  try {
    callback(null, origin === undefined || getCorsOrigins().includes(origin));
  } catch {
    callback(null, false);
  }
}
