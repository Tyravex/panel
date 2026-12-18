import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PrismaService } from '@/prisma/prisma.service';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { PanelBackupStore } from './panel-backup.store';
import { SystemTaskRepository } from '../operations/system-task.repository';
import { ConfigurationRepository } from '../configuration/configuration.repository';
import { backupSource } from './backup-retention';
import {
  systemOperationSummarySelect,
  toSystemOperationSummary,
} from '../operations/system-operation-summary';

type ActorRequest = { user: { id: number; username: string } };
@Controller('admin/system/backups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PanelBackupsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: PanelBackupStore,
    private readonly tasks: SystemTaskRepository,
    private readonly sensitive: SensitiveActionsService,
    private readonly configuration: ConfigurationRepository,
  ) {}
  @Get()
  @Permissions('backup:read')
  @Header('Cache-Control', 'no-store')
  async list() {
    const config = (await this.configuration.read('backups')).value;
    const counts = await this.prisma.$queryRaw<
      { source: string; count: bigint }[]
    >`
      SELECT CASE WHEN "payload"->>'source' = 'automatic' OR "dedupeKey" LIKE 'panel-backup:%' THEN 'automatic' ELSE 'manual' END AS "source", COUNT(*) AS "count"
      FROM "SystemTask" WHERE "kind"='PANEL_BACKUP' AND "status"='SUCCEEDED' AND COALESCE("result"->>'deleted', 'false') <> 'true'
      GROUP BY 1`;
    return {
      readiness: await this.store.readiness(),
      storage: {
        usedBytes: await this.store.usage(),
        limitBytes:
          config.storageLimitMb === null
            ? null
            : config.storageLimitMb * 1048576,
        manualCount: Number(
          counts.find((row) => row.source === 'manual')?.count ?? 0,
        ),
        automaticCount: Number(
          counts.find((row) => row.source === 'automatic')?.count ?? 0,
        ),
        manualLimit: config.manualRetentionCount,
        automaticLimit: config.retentionCount,
      },
      items: (
        await this.prisma.systemTask.findMany({
          where: { kind: { in: ['PANEL_BACKUP', 'BACKUP_VERIFY'] } },
          select: {
            ...systemOperationSummarySelect,
            // Legacy automatic backups may identify their source only in this private payload.
            payload: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
        })
      ).map((row) => {
        const summary = toSystemOperationSummary(row);
        if (row.kind === 'PANEL_BACKUP') summary.source = backupSource(row);
        return summary;
      }),
    };
  }
  @Post()
  @Permissions('backup:create')
  async create(
    @Body() body: { confirmationPassword?: unknown },
    @Req() request: ActorRequest,
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    if (!(await this.store.readiness()).ready)
      throw new BadRequestException('BACKUP_CONFIGURATION_REQUIRED');
    if (
      await this.prisma.systemTask.count({
        where: { kind: 'PANEL_BACKUP', status: { in: ['PENDING', 'RUNNING'] } },
      })
    )
      throw new BadRequestException('BACKUP_ALREADY_ACTIVE');
    return this.tasks.enqueue(
      'PANEL_BACKUP',
      { source: 'manual' },
      { actor: request.user },
    );
  }
  private async backup(id: string) {
    const row = await this.prisma.systemTask.findUnique({ where: { id } });
    if (
      row?.kind !== 'PANEL_BACKUP' ||
      row.status !== 'SUCCEEDED' ||
      !row.result ||
      typeof row.result !== 'object' ||
      Array.isArray(row.result) ||
      row.result.deleted === true
    )
      throw new NotFoundException('BACKUP_NOT_FOUND');
    return row.result;
  }
  @Post(':id/download')
  @Permissions('backup:download')
  @Header('Cache-Control', 'no-store')
  async download(
    @Param('id') id: string,
    @Body() body: { confirmationPassword?: unknown },
    @Req() request: ActorRequest,
    @Res() response: Response,
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    await this.backup(id);
    await this.prisma.adminAuditLog.create({
      data: {
        actorId: request.user.id,
        action: 'PANEL_BACKUP_DOWNLOADED',
        targetType: 'PANEL_SETTING',
        targetId: id,
      },
    });
    const stream = await this.store.stream(id);
    response
      .type('application/octet-stream')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="tyravex-${id}.tvxbackup"`,
      );
    await pipeline(stream, response);
  }
  @Post(':id/verify')
  @Permissions('backup:restore')
  async verify(
    @Param('id') id: string,
    @Body() body: { confirmationPassword?: unknown },
    @Req() request: ActorRequest,
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    await this.backup(id);
    return this.tasks.enqueue(
      'BACKUP_VERIFY',
      { backupId: id },
      { actor: request.user },
    );
  }
}
