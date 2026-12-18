import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { SystemTaskRepository } from '../operations/system-task.repository';
import { PanelMailService } from './panel-mail.service';
import { PrismaService } from '@/prisma/prisma.service';
import { MailConnectionTestDto } from './mail-connection-test.dto';
import {
  systemOperationSummarySelect,
  toSystemOperationSummary,
} from '../operations/system-operation-summary';

@Controller('admin/system/mail')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PanelMailController {
  constructor(
    private readonly mail: PanelMailService,
    private readonly tasks: SystemTaskRepository,
    private readonly sensitive: SensitiveActionsService,
    private readonly prisma: PrismaService,
  ) {}
  @Get()
  @Permissions('mail:read')
  @Header('Cache-Control', 'no-store')
  async readiness() {
    return {
      ...(await this.mail.readiness()),
      items: (
        await this.prisma.systemTask.findMany({
          where: { kind: 'MAIL_TEST' },
          select: systemOperationSummarySelect,
          orderBy: { createdAt: 'desc' },
          take: 10,
        })
      ).map(toSystemOperationSummary),
    };
  }
  @Post('test')
  @Permissions('mail:manage')
  async test(
    @Req() request: { user: { id: number; username: string; email: string } },
    @Body() body: { confirmationPassword?: unknown },
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    if (!(await this.mail.readiness()).ready)
      throw new BadRequestException('SMTP_CONFIGURATION_REQUIRED');
    return this.tasks.enqueue(
      'MAIL_TEST',
      { email: request.user.email },
      {
        encrypted: true,
        actor: request.user,
        dedupeKey: `mail-test:${request.user.id}:${Math.floor(Date.now() / 60000)}`,
      },
    );
  }
  @Post('verify-connection')
  @HttpCode(200)
  @Permissions('mail:manage')
  async verifyConnection(
    @Req() request: { user: { id: number } },
    @Body() input: MailConnectionTestDto,
  ) {
    // Password verification applies the shared sensitive-action rate limit before any SMTP connection.
    await this.sensitive.verifyPassword(
      request.user.id,
      input.confirmationPassword,
    );
    return this.mail.verifyConnection();
  }
}
