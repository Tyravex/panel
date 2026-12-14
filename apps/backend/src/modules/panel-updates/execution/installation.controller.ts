import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { panelUpdateVersion } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PanelUpdateHostChannel } from './host-channel';
import { PanelInstallationRepository } from './installation.repository';
import { PANEL_BUILD } from '../panel-build';
type Actor = { user: { id: number; username: string } };
@Controller('admin/panel-updates/installer')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PanelInstallationController {
  constructor(
    private readonly channel: PanelUpdateHostChannel,
    private readonly operations: PanelInstallationRepository,
    private readonly sensitive: SensitiveActionsService,
    private readonly configuration: ConfigurationRepository,
  ) {}
  @Get() @Permissions('settings:read') async status() {
    return {
      executor:
        PANEL_BUILD.channel === 'development'
          ? { available: false, reason: 'DEVELOPMENT' }
          : this.channel.status(),
      operations: await this.operations.list(),
    };
  }
  private async target(raw: unknown) {
    const version = panelUpdateVersion(raw);
    if (!version || version !== raw)
      throw new BadRequestException('UPDATE_VERSION_INVALID');
    if (PANEL_BUILD.channel === 'development')
      throw new BadRequestException('UPDATE_DEVELOPMENT_WORKSPACE_PROTECTED');
    const settings = (await this.configuration.read('updates')).value;
    if (
      (settings.channel === 'stable' && version.includes('-')) ||
      (settings.pinnedVersion && version !== settings.pinnedVersion) ||
      settings.ignoredVersions.includes(version)
    )
      throw new BadRequestException('UPDATE_POLICY_BLOCKED');
    if (!this.channel.status().available)
      throw new BadRequestException('PANEL_UPDATE_EXECUTOR_UNAVAILABLE');
    return version;
  }
  @Post('plan') @Permissions('settings:manage', 'system:manage') async plan(
    @Body() body: { version?: unknown },
    @Req() request: Actor,
  ) {
    return this.operations.enqueue(
      'PLAN',
      await this.target(body?.version),
      {},
      request.user,
    );
  }
  @Post('download')
  @Permissions('settings:manage', 'system:manage')
  async download(@Body() body: { version?: unknown }, @Req() request: Actor) {
    return this.operations.enqueue(
      'DOWNLOAD',
      await this.target(body?.version),
      {},
      request.user,
    );
  }
  @Post('install')
  @Permissions('settings:manage', 'system:manage', 'backup:create')
  async install(
    @Body()
    body: {
      planId?: unknown;
      planHash?: unknown;
      confirmationPassword?: unknown;
      approveMigrations?: unknown;
      approvePrerelease?: unknown;
    },
    @Req() request: Actor,
  ) {
    if (
      typeof body?.planId !== 'string' ||
      typeof body.planHash !== 'string' ||
      typeof body.approveMigrations !== 'boolean' ||
      typeof body.approvePrerelease !== 'boolean'
    )
      throw new BadRequestException('UPDATE_PLAN_REQUIRED');
    const plan = await this.operations.plan(body.planId, body.planHash);
    await this.target(plan.version);
    if (plan.pendingMigrations.length && !body.approveMigrations)
      throw new BadRequestException('UPDATE_MIGRATION_APPROVAL_REQUIRED');
    if (plan.version.includes('-') && !body.approvePrerelease)
      throw new BadRequestException('UPDATE_MANUAL_APPROVAL_REQUIRED');
    await this.sensitive.verifyPassword(
      request.user.id,
      body.confirmationPassword,
    );
    return this.operations.enqueue(
      'INSTALL',
      plan.version,
      {
        planId: plan.id,
        planHash: plan.planHash,
        previousVersion: plan.previousVersion,
        pendingMigrations: plan.pendingMigrations.length,
        approveMigrations: body.approveMigrations,
        automatic: false,
      },
      request.user,
      `panel-update:install:${plan.id}:${plan.planHash}`,
    );
  }
}
