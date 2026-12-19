import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { getCorsOrigins } from '@/cors-origins';
export const METHOD_BINDING_COOKIE = 'tyravex_login_binding';
export function methodOrigin() {
  try {
    const url = new URL(process.env.PANEL_PUBLIC_URL || getCorsOrigins()[0]);
    if (
      url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      )
    )
      throw new Error();
    if (url.username || url.password) throw new Error();
    return { origin: url.origin, rpId: url.hostname.replace(/^\[|\]$/g, '') };
  } catch {
    throw new ServiceUnavailableException('LOGIN_METHOD_ORIGIN_REQUIRED');
  }
}
export function methodCallback(providerId: string) {
  const publicUrl = new URL(methodOrigin().origin);
  const localDevelopment =
    process.env.NODE_ENV !== 'production' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(publicUrl.hostname);
  if (localDevelopment) publicUrl.port = process.env.PORT || '3000';
  const raw =
    process.env.PANEL_AUTH_CALLBACK_URL ||
    `${publicUrl.origin}${localDevelopment ? '' : '/api'}`;
  const url = new URL(raw);
  if (
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    !/^\/[A-Za-z0-9/_-]*$/.test(url.pathname) ||
    url.search ||
    url.hash
  )
    throw new ServiceUnavailableException('LOGIN_METHOD_CALLBACK_REQUIRED');
  return `${url.origin}${url.pathname.replace(/\/$/, '')}/auth/methods/providers/${encodeURIComponent(providerId)}/callback`;
}
export function assertMethodOrigin(request: Request) {
  if (request.get('origin') !== methodOrigin().origin)
    throw new ForbiddenException('LOGIN_METHOD_ORIGIN_MISMATCH');
}
export function browserBinding(request: Request, response?: Response) {
  const value: unknown = request.cookies?.[METHOD_BINDING_COOKIE];
  const valid = typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
  if (!valid && !response)
    throw new BadRequestException('LOGIN_METHOD_EXPIRED');
  const binding = valid ? value : randomBytes(32).toString('base64url');
  // Starting another ceremony extends the browser binding through its full lifetime.
  response?.cookie(METHOD_BINDING_COOKIE, binding, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 600_000,
  });
  return binding;
}
export const containsControlCharacters = (value: string) =>
  Array.from(value).some((character) => character.charCodeAt(0) < 32);
export function methodName(value: unknown) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > 64 ||
    containsControlCharacters(value)
  )
    throw new BadRequestException('LOGIN_METHOD_NAME_INVALID');
  return value.trim();
}
