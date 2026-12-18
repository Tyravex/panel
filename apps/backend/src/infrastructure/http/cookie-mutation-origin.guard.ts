import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { getCorsOrigins } from '@/cors-origins';
import {
  assertTrustedCookieMutation,
  type CookieMutationRequest,
} from './cookie-mutation-origin.policy';

@Injectable()
export class CookieMutationOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    let trustedOrigins: string[];
    try {
      trustedOrigins = getCorsOrigins();
    } catch {
      throw new ForbiddenException('MUTATION_ORIGIN_NOT_ALLOWED');
    }
    assertTrustedCookieMutation(
      context.switchToHttp().getRequest<CookieMutationRequest>(),
      trustedOrigins,
    );
    return true;
  }
}
