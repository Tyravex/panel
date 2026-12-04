import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceSftpService } from './service-sftp.service';
import { nodeBearer } from './node-bearer';
type Actor = { user: { id: number } };
@Controller('services/:id/sftp')
@UseGuards(JwtAuthGuard)
export class ServiceSftpController {
  constructor(private readonly sftp: ServiceSftpService) {}
  @Get() @Header('Cache-Control', 'no-store') read(
    @Req() r: Actor,
    @Param('id') id: string,
  ) {
    return this.sftp.read(r.user.id, id);
  }
  @Post('credentials') @Header('Cache-Control', 'no-store') issue(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.sftp.issue(r.user.id, id, input);
  }
  @Delete('credentials/:credentialId') revoke(
    @Req() r: Actor,
    @Param('id') id: string,
    @Param('credentialId') credential: string,
  ) {
    return this.sftp.revoke(r.user.id, id, credential);
  }
}
@Controller('admin/services/:id/sftp')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceSftpController {
  constructor(private readonly sftp: ServiceSftpService) {}
  @Get()
  @Permissions('service:manage:any')
  @Header('Cache-Control', 'no-store')
  read(@Req() r: Actor, @Param('id') id: string) {
    return this.sftp.read(r.user.id, id, true);
  }
  @Post('credentials')
  @Permissions('service:manage:any')
  @Header('Cache-Control', 'no-store')
  issue(@Req() r: Actor, @Param('id') id: string, @Body() input: unknown) {
    return this.sftp.issue(r.user.id, id, input, true);
  }
  @Delete('credentials/:credentialId')
  @Permissions('service:manage:any')
  revoke(
    @Req() r: Actor,
    @Param('id') id: string,
    @Param('credentialId') credential: string,
  ) {
    return this.sftp.revoke(r.user.id, id, credential, true);
  }
}
@Controller('agent/nodes/:nodeId/sftp')
export class AgentServiceSftpController {
  constructor(private readonly sftp: ServiceSftpService) {}
  @Post('validate') @Header('Cache-Control', 'no-store') validate(
    @Req() r: Request,
    @Param('nodeId') node: string,
    @Body() input: unknown,
  ) {
    return this.sftp.validate(node, nodeBearer(r), input);
  }
}
