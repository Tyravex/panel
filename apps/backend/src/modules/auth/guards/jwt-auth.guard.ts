import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { UserDTO } from '@shared/types';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /**
   * Optional: handle errors globally for cleaner responses
   */
  handleRequest<TUser = UserDTO>(
    err: unknown,
    user: TUser | null | false,
  ): TUser {
    if (err || !user) {
      throw new UnauthorizedException('Unauthorized');
    }

    return user; // gets attached to req.user
  }
}
