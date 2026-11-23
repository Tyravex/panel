import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceSchedulesService } from './service-schedules.service';
type Actor = { user: { id: number } };
function revision(value: string) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 1)
    throw new BadRequestException('INVALID_SCHEDULE_VERSION');
  return result;
}

@Controller('services/:serviceId/schedules')
@UseGuards(JwtAuthGuard)
export class ServiceSchedulesController {
  constructor(private readonly schedules: ServiceSchedulesService) {}
  @Get() @Header('Cache-Control', 'no-store') list(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
  ) {
    return this.schedules.list(req.user.id, serviceId);
  }
  @Get('history') @Header('Cache-Control', 'no-store') history(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.history(req.user.id, serviceId, query);
  }
  @Post() create(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Body() body: unknown,
  ) {
    return this.schedules.save(req.user.id, serviceId, body);
  }
  @Patch(':id') update(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.schedules.save(req.user.id, serviceId, body, id);
  }
  @Delete(':id') remove(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Query('version') version: string,
  ) {
    return this.schedules.remove(req.user.id, serviceId, id, revision(version));
  }
}
@Controller('admin/services/:serviceId/schedules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceSchedulesController {
  constructor(private readonly schedules: ServiceSchedulesService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  list(@Req() req: Actor, @Param('serviceId') serviceId: string) {
    return this.schedules.list(req.user.id, serviceId, true);
  }
  @Get('history')
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  history(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.schedules.history(req.user.id, serviceId, query, true);
  }
  @Post() @Permissions('service:manage:any') create(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Body() body: unknown,
  ) {
    return this.schedules.save(req.user.id, serviceId, body, undefined, true);
  }
  @Patch(':id') @Permissions('service:manage:any') update(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.schedules.save(req.user.id, serviceId, body, id, true);
  }
  @Delete(':id') @Permissions('service:manage:any') remove(
    @Req() req: Actor,
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Query('version') version: string,
  ) {
    return this.schedules.remove(
      req.user.id,
      serviceId,
      id,
      revision(version),
      true,
    );
  }
}
