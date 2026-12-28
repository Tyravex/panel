import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { MaintenancePolicy } from './maintenance.policy';

@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(
    private readonly policy: MaintenancePolicy,
    private readonly auth: JwtAuthGuard,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    const request = context
      .switchToHttp()
      .getRequest<
        Request & { user?: { roles: string[]; permissions: string[] } }
      >();
    const path = request.path;
    // Agent transport and authenticated completion callbacks must remain available.
    if (
      request.method === 'OPTIONS' ||
      path.startsWith('/agent/') ||
      /^\/nodes\/[^/]+\/heartbeat$/.test(path) ||
      /^\/nodes\/[^/]+\/agent-update-worker\/(poll|[a-f0-9-]{36}\/report)$/.test(
        path,
      ) ||
      path === '/maintenance' ||
      path === '/branding' ||
      path.startsWith('/branding/assets/') ||
      path === '/status' ||
      path === '/status/health' ||
      path === '/status/build' ||
      (request.method === 'GET' && path === '/setup/status') ||
      (request.method === 'GET' && path.startsWith('/setup/reset/')) ||
      /^\/auth\/(login|logout|refresh|activity|mfa|password-reset|email-verification)(\/|$)/.test(
        path,
      )
    )
      return true;
    const status = await this.policy.status();
    if (
      status.updateLocked &&
      !['GET', 'HEAD'].includes(request.method) &&
      !path.startsWith('/admin/panel-updates/')
    )
      throw new ServiceUnavailableException('PANEL_UPDATE_IN_PROGRESS');
    if (
      !status.active ||
      status.mode === 'banner' ||
      (status.mode === 'read-only' && ['GET', 'HEAD'].includes(request.method))
    )
      return true;
    try {
      if (await this.auth.canActivate(context)) {
        if (
          request.user?.roles.includes('Owner') ||
          request.user?.permissions.includes('maintenance:bypass')
        )
          return true;
      }
    } catch {
      /* A maintenance response reveals no authentication details. */
    }
    const response = context.switchToHttp().getResponse<Response>();
    response.setHeader(
      'Retry-After',
      status.endsAt
        ? Math.max(
            1,
            Math.ceil((Date.parse(status.endsAt) - Date.now()) / 1000),
          )
        : 60,
    );
    throw new ServiceUnavailableException('PANEL_MAINTENANCE');
  }
}
