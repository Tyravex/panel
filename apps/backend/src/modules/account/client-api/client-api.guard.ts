import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import {
  AccountCredentialStore,
  type ApiPrincipal,
} from '../credentials/account-credential.store';
export type ClientRequest = Request & { clientKey: ApiPrincipal };
@Injectable()
export class ClientApiGuard implements CanActivate {
  constructor(
    private readonly store: AccountCredentialStore,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<ClientRequest>();
    const ip = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    if (
      !(await this.limits.consumeBucket('client-api-ip', ip, 120, 60)).allowed
    )
      throw new HttpException('ACCOUNT_API_RATE_LIMITED', 429);
    const header = request.headers.authorization;
    if (
      typeof header !== 'string' ||
      !header.startsWith('Bearer tyx_') ||
      header.length > 128
    )
      throw new UnauthorizedException('ACCOUNT_API_KEY_INVALID');
    request.clientKey = await this.store.authenticate(header.slice(7));
    if (
      !(
        await this.limits.consumeBucket(
          'client-api-key',
          request.clientKey.id,
          60,
          60,
        )
      ).allowed
    )
      throw new HttpException('ACCOUNT_API_RATE_LIMITED', 429);
    return true;
  }
}
