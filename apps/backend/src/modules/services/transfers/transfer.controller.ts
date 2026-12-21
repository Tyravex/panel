import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { agentSessionAuth } from '@/modules/nodes/transport/http/agent-session-auth';
import { TransferPlanService } from './transfer-plan.service';
import { TransferTransportService } from './transfer-transport.service';
import { transferObject } from './transfer-contract';

@Controller('admin/services/:id/transfers')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('service:read:any', 'service:migrate:any')
export class ServiceTransferController {
  constructor(private readonly transfers: TransferPlanService) {}
  @Get() @Header('Cache-Control', 'no-store') view(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return this.transfers.view(req.user.id, id);
  }
  @Post('preview') @Header('Cache-Control', 'no-store') preview(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.transfers.preview(req.user.id, id, body);
  }
  @Post(':transferId/apply') @Header('Cache-Control', 'no-store') apply(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('transferId') transferId: string,
    @Body() body: unknown,
  ) {
    return this.transfers.apply(req.user.id, id, transferId, body);
  }
  @Post(':transferId/cancel') @Header('Cache-Control', 'no-store') cancel(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('transferId') transferId: string,
  ) {
    return this.transfers.control(req.user.id, id, transferId, 'cancel');
  }
  @Post(':transferId/resume') @Header('Cache-Control', 'no-store') resume(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('transferId') transferId: string,
  ) {
    return this.transfers.control(req.user.id, id, transferId, 'resume');
  }
}

@Controller('agent/nodes/:nodeId/transfers/:requestId')
export class AgentTransferController {
  constructor(private readonly transport: TransferTransportService) {}
  @Post('request') @Header('Cache-Control', 'no-store') request(
    @Req() req: Request,
    @Param('nodeId') node: string,
    @Param('requestId') id: string,
    @Body() body: unknown,
  ) {
    const auth = agentSessionAuth(req, body);
    return this.transport.request(node, auth.token, id, auth.sessionId);
  }
  @Post('result')
  @UseInterceptors(
    FileInterceptor('result', {
      limits: {
        fileSize: 12 * 1024 * 1024,
        files: 1,
        fields: 1,
        parts: 3,
        fieldSize: 256,
      },
    }),
  )
  @Header('Cache-Control', 'no-store')
  result(
    @Req() req: Request,
    @Param('nodeId') node: string,
    @Param('requestId') id: string,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    const auth = agentSessionAuth(req, body);
    let data: unknown;
    try {
      data = JSON.parse(file?.buffer.toString('utf8') ?? '');
    } catch {
      throw new BadRequestException('TRANSFER_RESULT_INVALID');
    }
    if (!transferObject(data))
      throw new BadRequestException('TRANSFER_RESULT_INVALID');
    return this.transport.result(node, auth.token, id, auth.sessionId, data);
  }
}
