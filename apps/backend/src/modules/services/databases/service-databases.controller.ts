import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceDatabasesService } from './service-databases.service';
import { DatabaseHostsService } from './database-hosts.service';
import {
  CreateDatabaseDto,
  CreateDatabaseUserDto,
  DatabaseHostDto,
  DatabasePolicyDto,
} from './database.dto';
type Actor = { user: { id: number } };

@Controller('services/:id/databases')
@UseGuards(JwtAuthGuard)
export class ServiceDatabasesController {
  constructor(private readonly databases: ServiceDatabasesService) {}
  @Get() @Header('Cache-Control', 'no-store') list(
    @Request() req: Actor,
    @Param('id') id: string,
  ) {
    return this.databases.overview(req.user.id, id);
  }
  @Post() create(
    @Request() req: Actor,
    @Param('id') id: string,
    @Body() dto: CreateDatabaseDto,
  ) {
    return this.databases.create(req.user.id, id, dto);
  }
  @Delete(':databaseId') remove(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
  ) {
    return this.databases.remove(req.user.id, id, databaseId);
  }
  @Post(':databaseId/users') addUser(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Body() dto: CreateDatabaseUserDto,
  ) {
    return this.databases.createUser(req.user.id, id, databaseId, dto.grant);
  }
  @Post(':databaseId/users/:userId/reset-password') reset(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.resetPassword(req.user.id, id, databaseId, userId);
  }
  @Post(':databaseId/users/:userId/credentials')
  @Header('Cache-Control', 'no-store')
  credentials(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.credentials(req.user.id, id, databaseId, userId);
  }
  @Delete(':databaseId/users/:userId') removeUser(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.removeUser(req.user.id, id, databaseId, userId);
  }
}
@Controller('admin/services/:id/databases')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('service:manage:any')
export class AdminServiceDatabasesController {
  constructor(private readonly databases: ServiceDatabasesService) {}
  @Get() @Header('Cache-Control', 'no-store') list(
    @Request() req: Actor,
    @Param('id') id: string,
  ) {
    return this.databases.overview(req.user.id, id, true);
  }
  @Post(':databaseId/recover') recover(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
  ) {
    return this.databases.recover(req.user.id, id, databaseId);
  }
  @Patch('policy') policy(
    @Request() req: Actor,
    @Param('id') id: string,
    @Body() dto: DatabasePolicyDto,
  ) {
    return this.databases.setPolicy(req.user.id, id, dto);
  }
  @Post() create(
    @Request() req: Actor,
    @Param('id') id: string,
    @Body() dto: CreateDatabaseDto,
  ) {
    return this.databases.create(req.user.id, id, dto, true);
  }
  @Delete(':databaseId') remove(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
  ) {
    return this.databases.remove(req.user.id, id, databaseId, true);
  }
  @Post(':databaseId/users') addUser(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Body() dto: CreateDatabaseUserDto,
  ) {
    return this.databases.createUser(
      req.user.id,
      id,
      databaseId,
      dto.grant,
      true,
    );
  }
  @Post(':databaseId/users/:userId/reset-password') reset(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.resetPassword(
      req.user.id,
      id,
      databaseId,
      userId,
      true,
    );
  }
  @Post(':databaseId/users/:userId/credentials')
  @Header('Cache-Control', 'no-store')
  credentials(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.credentials(
      req.user.id,
      id,
      databaseId,
      userId,
      true,
    );
  }
  @Delete(':databaseId/users/:userId') removeUser(
    @Request() req: Actor,
    @Param('id') id: string,
    @Param('databaseId') databaseId: string,
    @Param('userId') userId: string,
  ) {
    return this.databases.removeUser(req.user.id, id, databaseId, userId, true);
  }
}
@Controller('admin/database-hosts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('service:manage:any')
export class AdminDatabaseHostsController {
  constructor(private readonly hosts: DatabaseHostsService) {}
  @Get() @Header('Cache-Control', 'no-store') list() {
    return this.hosts.list();
  }
  @Get(':id') @Header('Cache-Control', 'no-store') details(
    @Param('id') id: string,
  ) {
    return this.hosts.details(id);
  }
  @Post() create(@Request() req: Actor, @Body() dto: DatabaseHostDto) {
    return this.hosts.save(req.user.id, dto);
  }
  @Patch(':id') update(
    @Request() req: Actor,
    @Param('id') id: string,
    @Body() dto: DatabaseHostDto,
  ) {
    return this.hosts.save(req.user.id, dto, id);
  }
  @Post(':id/test') test(@Request() req: Actor, @Param('id') id: string) {
    return this.hosts.test(req.user.id, id);
  }
  @Delete(':id') remove(@Request() req: Actor, @Param('id') id: string) {
    return this.hosts.remove(req.user.id, id);
  }
}
