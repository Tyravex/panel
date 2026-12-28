import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { NodesService } from '../nodes.service';
import { NodeUpdatesService } from './node-updates.service';
import { NodeUpdateWorkerService } from './node-update-worker.service';

@Controller('nodes/:id/agent-updates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('node:read')
export class NodeUpdatesController {
  constructor(
    private readonly updates: NodeUpdatesService,
    private readonly nodes: NodesService,
    private readonly sensitive: SensitiveActionsService,
  ) {}
  private async existing(id: string) {
    if (!(await this.nodes.findById(id)))
      throw new NotFoundException('Node not found');
  }
  @Get() @Header('Cache-Control', 'no-store') async get(
    @Param('id') id: string,
  ) {
    await this.existing(id);
    return this.updates.status(id);
  }
  @Post('check') @Permissions('node:manage') async check(
    @Param('id') id: string,
  ) {
    await this.existing(id);
    return this.updates.status(id, true);
  }
  @Patch('settings') @Permissions('node:manage') async settings(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: { user: { id: number } },
  ) {
    await this.existing(id);
    return this.updates.configure(id, body, req.user.id);
  }
  @Post('plan') @Permissions('node:manage', 'system:manage') async plan(
    @Param('id') id: string,
  ) {
    await this.existing(id);
    return this.updates.plan(id);
  }
  @Post('install') @Permissions('node:manage', 'system:manage') async install(
    @Param('id') id: string,
    @Body() body: { token?: unknown; confirmationPassword?: unknown },
    @Req() req: { user: { id: number } },
  ) {
    await this.existing(id);
    await this.sensitive.verifyPassword(
      req.user.id,
      body?.confirmationPassword,
    );
    return this.updates.install(id, body?.token, req.user.id);
  }
}

// Host worker authentication is independent of browser sessions and node connection status.
@Controller('nodes/:id/agent-update-worker')
export class NodeUpdateWorkerController {
  constructor(private readonly worker: NodeUpdateWorkerService) {}
  @Post('poll') @Header('Cache-Control', 'no-store') async poll(
    @Param('id') id: string,
    @Headers('x-node-token') token: string,
    @Body() body: Record<string, unknown>,
  ) {
    await this.worker.authenticate(id, token);
    return this.worker.poll(id, body);
  }
  @Post(':operationId/report')
  @Header('Cache-Control', 'no-store')
  async report(
    @Param('id') id: string,
    @Param('operationId') operationId: string,
    @Headers('x-node-token') token: string,
    @Body() body: Record<string, unknown>,
  ) {
    await this.worker.authenticate(id, token);
    return this.worker.report(id, operationId, body);
  }
}
