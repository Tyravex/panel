import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';

import { UserDTO } from '@shared/types';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AssignServiceEggDto } from './dto/assign-service-egg.dto';
import { CreateServiceDto } from './dto/create-service.dto';
import { SetServiceOwnerDto } from './dto/set-service-owner.dto';
import {
  SetServiceMemberDto,
  UpdateServiceMemberDto,
} from './dto/service-member.dto';
import { ServicesService } from './services.service';

interface AuthenticatedRequest {
  user: UserDTO;
}

@Controller('services')
@UseGuards(JwtAuthGuard)
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  getUserServices(@Request() req: AuthenticatedRequest) {
    return this.servicesService.getUserServices(req.user.id);
  }

  @Get('admin/all')
  getAllServices(@Request() req: AuthenticatedRequest) {
    this.assertPermission(req.user, 'service:read:any');
    return this.servicesService.getAllServices();
  }

  // Must be registered before the generic :id route.
  @Get('available-eggs')
  getAvailableEggs(
    @Request() req: AuthenticatedRequest,
    @Query('serviceId') serviceId?: string,
  ) {
    if (req.user.permissions?.includes('service:create'))
      return this.servicesService.getAvailableEggs();
    if (!serviceId || serviceId.length > 100)
      throw new ForbiddenException('SERVICE_PERMISSION_REQUIRED');
    return this.servicesService.getAvailableEggsForService(
      req.user.id,
      serviceId,
    );
  }

  @Get(':id')
  getService(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
  ) {
    return this.servicesService.getUserService(serviceId, req.user.id);
  }

  @Post()
  createService(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateServiceDto,
  ) {
    this.assertPermission(req.user, 'service:create');
    return this.servicesService.createService(req.user.id, dto);
  }

  @Patch(':id/egg')
  assignEgg(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
    @Body() dto: AssignServiceEggDto,
  ) {
    return this.servicesService.assignEgg(serviceId, req.user.id, dto.eggId);
  }
  @Post(':id/prepare-install')
  prepareInstall(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
  ) {
    return this.servicesService.prepareInstall(serviceId, req.user.id);
  }
  @Patch(':id/owner')
  setOwner(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
    @Body() dto: SetServiceOwnerDto,
  ) {
    this.assertPermission(req.user, 'service:transfer:any');
    return this.servicesService.setOwner(serviceId, req.user.id, dto);
  }

  @Get(':id/members')
  getMembers(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
  ) {
    return this.servicesService.getMembers(serviceId, req.user.id);
  }

  @Post(':id/members')
  addMember(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
    @Body() dto: SetServiceMemberDto,
  ) {
    return this.servicesService.addMember(serviceId, req.user.id, dto);
  }

  @Patch(':id/members/:userId')
  updateMember(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
    @Param('userId', ParseIntPipe) memberUserId: number,
    @Body() dto: UpdateServiceMemberDto,
  ) {
    return this.servicesService.updateMember(
      serviceId,
      req.user.id,
      memberUserId,
      dto,
    );
  }

  @Delete(':id/members/:userId')
  removeMember(
    @Request() req: AuthenticatedRequest,
    @Param('id') serviceId: string,
    @Param('userId', ParseIntPipe) memberUserId: number,
  ) {
    return this.servicesService.removeMember(
      serviceId,
      req.user.id,
      memberUserId,
    );
  }

  private assertPermission(user: UserDTO, permission: string): void {
    // Global RBAC permissions are authoritative, regardless of role name.
    if (!user.permissions?.includes(permission)) {
      throw new ForbiddenException(
        'Administrative service permission required',
      );
    }
  }
}
