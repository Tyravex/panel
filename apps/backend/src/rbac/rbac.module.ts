import { Module } from '@nestjs/common';
import { RolesGuard } from './guards/roles.guard';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';
import { DefaultRoleService } from './default-role.service';
import { PluginRoleManagementService } from './plugin-roles/plugin-role-management.service';

@Module({
  controllers: [RbacController],
  providers: [
    RolesGuard,
    RbacService,
    DefaultRoleService,
    PluginRoleManagementService,
  ],
  exports: [RolesGuard, RbacService, PluginRoleManagementService],
})
export class RbacModule {}
