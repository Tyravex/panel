import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { AdminUsersService } from './admin-users.service';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @Permissions('user:read')
  list(
    @Req() req: { user: { permissions?: string[] } },
    @Query('page') page?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query() query: Record<string, unknown> = {},
  ) {
    const extensions = Object.fromEntries(
      Object.entries(query).filter(
        ([key]) => !['page', 'search', 'status'].includes(key),
      ),
    );
    return this.users.list(
      page,
      search,
      status,
      extensions,
      req.user.permissions ?? [],
    );
  }

  @Get(':id/services')
  @Permissions('user:read')
  getServices(@Param('id', ParseIntPipe) id: number) {
    return this.users.getServices(id);
  }

  @Get(':id')
  @Permissions('user:read')
  get(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: { permissions?: string[] } },
  ) {
    return this.users.get(id, req.user.permissions ?? []);
  }

  @Post()
  @Permissions('user:create')
  create(
    @Body()
    body: {
      username?: string;
      email?: string;
      password?: string;
      firstName?: string | null;
      lastName?: string | null;
    },
    @Req() req: { user: { id: number } },
  ) {
    return this.users.create(body, req.user.id);
  }

  @Patch(':id')
  @Permissions('user:manage')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      username?: string;
      email?: string;
      firstName?: string | null;
      lastName?: string | null;
    },
    @Req() req: { user: { id: number } },
  ) {
    return this.users.update(id, body, req.user.id);
  }

  @Patch(':id/status')
  @Permissions('user:manage')
  setActive(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { isActive?: boolean },
    @Req() req: { user: { id: number } },
  ) {
    return this.users.setActive(id, body?.isActive, req.user.id);
  }
}
