import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  CONFIGURATION_PERMISSIONS,
  isConfigurationSection,
} from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationRepository } from './configuration.repository';
import { validateConfiguration } from '@shared/types';
import { isDeepStrictEqual } from 'node:util';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { PanelMailService } from '../mail/panel-mail.service';

type ActorRequest = {
  user: { id: number; username: string; permissions: string[] };
};
@Controller('admin/configuration')
@UseGuards(JwtAuthGuard)
export class ConfigurationController {
  constructor(
    private readonly configuration: ConfigurationRepository,
    private readonly prisma: PrismaService,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
    private readonly mail: PanelMailService,
  ) {}
  private section(value: string, request: ActorRequest, write = false) {
    if (!isConfigurationSection(value))
      throw new BadRequestException('INVALID_CONFIGURATION_SECTION');
    if (
      !request.user.permissions.includes(
        CONFIGURATION_PERMISSIONS[value][write ? 'manage' : 'read'],
      )
    )
      throw new ForbiddenException();
    return value;
  }
  @Get(':section')
  read(@Param('section') name: string, @Req() request: ActorRequest) {
    return this.configuration.read(this.section(name, request));
  }
  @Get(':section/history')
  history(
    @Param('section') name: string,
    @Query('page') page: string | undefined,
    @Req() request: ActorRequest,
  ) {
    return this.configuration.history(
      this.section(name, request),
      Number(page ?? 1),
    );
  }
  @Post(':section/preview')
  async preview(
    @Param('section') name: string,
    @Body() body: { value?: unknown; expectedVersion?: number },
    @Req() request: ActorRequest,
  ) {
    const section = this.section(name, request, true);
    if (section === 'updates') this.updatePermissions(body?.value, request);
    let next: Record<string, unknown>;
    try {
      next = validateConfiguration(section, body?.value) as unknown as Record<
        string,
        unknown
      >;
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'INVALID_CONFIGURATION',
      );
    }
    const current = await this.configuration.read(section);
    if (current.version !== body.expectedVersion)
      throw new BadRequestException('CONFIGURATION_CONFLICT');
    const previous = current.value as unknown as Record<string, unknown>;
    const changes = Object.keys(next)
      .filter(
        (field) =>
          field !== 'mfaRequiredSince' &&
          !isDeepStrictEqual(previous[field], next[field]),
      )
      .map((field) => ({ field, before: previous[field], after: next[field] }));
    const [activeJobs, queuedJobs, runningSchedules] =
      section === 'maintenance'
        ? await Promise.all([
            this.prisma.job.count({
              where: { status: { in: ['RUNNING', 'DISPATCHING'] } },
            }),
            this.prisma.job.count({
              where: { status: { in: ['PENDING', 'QUEUED'] } },
            }),
            this.prisma.serviceScheduleRun.count({
              where: { status: 'RUNNING' },
            }),
          ])
        : [0, 0, 0];
    return {
      section,
      version: current.version,
      changes,
      impact: { activeJobs, queuedJobs, runningSchedules },
    };
  }
  @Patch(':section')
  async save(
    @Param('section') name: string,
    @Body()
    body: {
      value?: unknown;
      expectedVersion?: number;
      confirmationPassword?: unknown;
    },
    @Req() request: ActorRequest,
  ) {
    const section = this.section(name, request, true);
    if (section === 'updates') this.updatePermissions(body?.value, request);
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    if (
      section === 'security' &&
      (body.value as { requireVerifiedEmailForInstall?: unknown } | undefined)
        ?.requireVerifiedEmailForInstall === true &&
      !(await this.configuration.read('security')).value
        .requireVerifiedEmailForInstall
    ) {
      const readiness = await this.mail.readiness();
      if (!readiness.ready || !readiness.publicUrlReady)
        throw new BadRequestException('MAIL_ENABLE_REQUIRED');
    }
    if (
      section === 'mail' &&
      (body.value as { enabled?: unknown } | undefined)?.enabled === false &&
      (await this.configuration.read('security')).value
        .requireVerifiedEmailForInstall
    )
      throw new BadRequestException('EMAIL_POLICY_ENABLED');
    if (
      section === 'security' &&
      (body.value as { requireAdminMfa?: unknown } | undefined)
        ?.requireAdminMfa === true
    ) {
      const status = await this.mfa.status(request.user.id);
      if (!status.enabled || !status.keyReady)
        throw new BadRequestException('MFA_SETUP_REQUIRED_BEFORE_POLICY');
    }
    return this.configuration.save(
      section,
      body?.value,
      body?.expectedVersion as number,
      request.user,
    );
  }
  @Post(':section/export')
  export(@Param('section') name: string, @Req() request: ActorRequest) {
    return this.configuration.export([this.section(name, request)]);
  }
  private updatePermissions(value: unknown, request: ActorRequest) {
    const next = value as
      | { automaticDownload?: unknown; automaticInstall?: unknown }
      | undefined;
    if (
      (next?.automaticDownload === true || next?.automaticInstall === true) &&
      !request.user.permissions.includes('system:manage')
    )
      throw new ForbiddenException();
    if (
      next?.automaticInstall === true &&
      !request.user.permissions.includes('backup:create')
    )
      throw new ForbiddenException();
  }
}
