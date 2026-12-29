import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { HytaleAuthorizationPurpose } from '@shared/types';

const OAUTH = 'https://oauth.accounts.hytale.com/oauth2/';
export const hytaleClient = (purpose: HytaleAuthorizationPurpose) =>
  purpose === 'download' ? 'hytale-downloader' : 'hytale-server';
export const hytaleScope = (purpose: HytaleAuthorizationPurpose) =>
  purpose === 'download' ? 'auth:downloader' : 'openid offline auth:server';
export function validHytaleToken(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 16384 &&
    !/[\s\0]/.test(value)
  );
}

@Injectable()
export class HytaleOAuthClient {
  /** Fixed provider endpoints, bounded responses and no redirects keep credentials out of arbitrary hosts. */
  private async request(
    url: string,
    init: RequestInit,
  ): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException('HYTALE_PROVIDER_UNAVAILABLE');
    }
    const reader = response.body?.getReader();
    if (!reader)
      throw new ServiceUnavailableException('HYTALE_PROVIDER_INVALID');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 65536) {
          await reader.cancel();
          throw new Error();
        }
        chunks.push(value);
      }
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new Error();
      const value = body as Record<string, unknown>;
      if (
        !response.ok &&
        ![
          'authorization_pending',
          'slow_down',
          'access_denied',
          'expired_token',
        ].includes(String(value.error))
      )
        throw new ServiceUnavailableException(
          response.status === 401 || response.status === 403
            ? 'HYTALE_REAUTHORIZE_REQUIRED'
            : 'HYTALE_PROVIDER_UNAVAILABLE',
        );
      return value;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('HYTALE_PROVIDER_INVALID');
    } finally {
      reader.releaseLock();
    }
  }
  private form(path: string, values: Record<string, string>) {
    return this.request(OAUTH + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(values),
    });
  }
  async begin(purpose: HytaleAuthorizationPurpose) {
    const value = await this.form('device/auth', {
      client_id: hytaleClient(purpose),
      scope: hytaleScope(purpose),
    });
    if (
      !validHytaleToken(value.device_code) ||
      typeof value.user_code !== 'string' ||
      !/^[A-Za-z0-9-]{4,64}$/.test(value.user_code) ||
      !Number.isSafeInteger(value.expires_in) ||
      Number(value.expires_in) < 30 ||
      Number(value.expires_in) > 1800
    )
      throw new ServiceUnavailableException('HYTALE_PROVIDER_INVALID');
    const uri = String(value.verification_uri);
    // Display only the documented provider destinations; never trust an arbitrary authorization link.
    if (
      ![
        'https://accounts.hytale.com/device',
        'https://oauth.accounts.hytale.com/oauth2/device/verify',
      ].includes(uri)
    )
      throw new ServiceUnavailableException('HYTALE_PROVIDER_INVALID');
    return {
      deviceCode: value.device_code,
      userCode: value.user_code,
      verificationUri: uri,
      expiresAt: new Date(Date.now() + Number(value.expires_in) * 1000),
      interval: Math.max(5, Math.min(60, Number(value.interval) || 5)),
    };
  }
  poll(purpose: HytaleAuthorizationPurpose, deviceCode: string) {
    return this.form('token', {
      client_id: hytaleClient(purpose),
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: deviceCode,
    });
  }
  refresh(purpose: HytaleAuthorizationPurpose, token: string) {
    return this.form('token', {
      client_id: hytaleClient(purpose),
      grant_type: 'refresh_token',
      refresh_token: token,
    });
  }
  profiles(token: string) {
    return this.request(
      'https://account-data.hytale.com/my-account/get-profiles',
      { headers: { Authorization: `Bearer ${token}` } },
    );
  }
  session(token: string, uuid: string) {
    return this.request('https://sessions.hytale.com/game-session/new', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uuid }),
    });
  }
}

export function checkedHytaleTokens(value: Record<string, unknown>) {
  if (
    !validHytaleToken(value.access_token) ||
    !validHytaleToken(value.refresh_token) ||
    !Number.isSafeInteger(value.expires_in) ||
    Number(value.expires_in) < 60 ||
    Number(value.expires_in) > 86400
  )
    throw new BadRequestException('HYTALE_PROVIDER_INVALID');
  return {
    accessToken: value.access_token,
    refreshToken: value.refresh_token,
    expiresAt: String(Date.now() + Number(value.expires_in) * 1000),
  };
}
