import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { matchesSetupToken, setupTokenDigest } from './setup-token';

@Injectable()
export class SetupGuard implements CanActivate {
  private readonly digest = setupTokenDigest();
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();
  private rateLimited(
    context: ExecutionContext,
    until: number,
    now: number,
  ): never {
    const retryAfterSeconds = Math.max(1, Math.ceil((until - now) / 1000));
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', String(retryAfterSeconds));
    throw new HttpException(
      { statusCode: 429, message: 'SETUP_RATE_LIMITED', retryAfterSeconds },
      429,
    );
  }
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    for (const [key, value] of this.attempts)
      if (value.until <= now) this.attempts.delete(key);
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    let attempt = this.attempts.get(key);
    if (!attempt) {
      if (this.attempts.size >= 500)
        this.rateLimited(
          context,
          Math.min(
            ...Array.from(this.attempts.values(), (value) => value.until),
          ),
          now,
        );
      attempt = { count: 0, until: now + 60_000 };
      this.attempts.set(key, attempt);
    }
    if (++attempt.count > 12) this.rateLimited(context, attempt.until, now);
    if (!matchesSetupToken(req.headers['x-tyravex-setup-token'], this.digest))
      throw new UnauthorizedException('SETUP_TOKEN_REQUIRED');
    return true;
  }
}
