import { PluginRuntimeModule } from '@/modules/plugins/sdk/plugin-runtime.module';
import { ServiceAppearanceService } from './preferences/service-appearance.service';
import { ChangePasswordService } from './security/change-password.service';
import {
  ChangePasswordController,
  PasswordChangeRateLimitGuard,
} from './security/change-password.controller';
import { ServiceAppearanceController } from './preferences/service-appearance.controller';
import { Module } from '@nestjs/common';
import { AvatarController } from './profile/avatar/avatar.controller';
import { AvatarService } from './profile/avatar/avatar.service';
import { UsersService } from './users.service';
import { AdminUsersService } from './admin-users.service';
import { AdminUsersController } from './admin-users.controller';
import { PrismaModule } from '@/prisma/prisma.module';
import { UserController } from '@/modules/users/users.controller';
import { AuthModule } from '@/modules/auth/auth.module';

@Module({
  imports: [PluginRuntimeModule, AuthModule, PrismaModule],
  providers: [
    AvatarService,
    ChangePasswordService,
    PasswordChangeRateLimitGuard,
    ServiceAppearanceService,
    UsersService,
    AdminUsersService,
  ],
  controllers: [
    AvatarController,
    ChangePasswordController,
    ServiceAppearanceController,
    UserController,
    AdminUsersController,
  ],
  exports: [UsersService],
})
export class UsersModule {}
