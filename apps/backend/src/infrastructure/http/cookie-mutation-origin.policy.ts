import { ForbiddenException } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';

export interface CookieMutationRequest {
  headers: IncomingHttpHeaders;
  cookies?: Record<string, unknown>;
}

/** CORS controls response visibility; cookie-authenticated mutations also need a trusted request source. */
export function assertTrustedCookieMutation(
  request: CookieMutationRequest,
  trustedOrigins: readonly string[],
): void {
  const reject = () => {
    throw new ForbiddenException('MUTATION_ORIGIN_NOT_ALLOWED');
  };
  const origin = request.headers.origin;
  if (origin !== undefined) {
    if (typeof origin !== 'string' || !trustedOrigins.includes(origin))
      reject();
    // A configured cross-origin frontend is valid even when Fetch Metadata calls it cross-site.
    return;
  }

  const site = request.headers['sec-fetch-site'];
  if (site === 'same-origin') return;
  if (site !== undefined) reject();

  const accessCookie =
    typeof request.cookies?.access_token === 'string' ||
    /(?:^|;)\s*access_token\s*=/.test(request.headers.cookie ?? '');
  const bearer = request.headers.authorization;
  // JwtStrategy selects the access cookie first. A dummy Bearer header must never bypass that cookie's CSRF checks.
  if (
    !accessCookie &&
    typeof bearer === 'string' &&
    /^Bearer\s+\S+$/i.test(bearer)
  )
    return;
  // Without Origin or browser-controlled same-origin metadata, a cookie does not prove user intent.
  // Cookie-only CLI clients can use an explicit trusted Origin or switch to Bearer authentication.
  reject();
}
