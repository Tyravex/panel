import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginRoleManagementService } from './plugin-roles/plugin-role-management.service';
import type {
  RoleInput as RoleMutationInput,
  RolePermission,
} from '@shared/types';
import { invalidateNotifications } from '@/modules/notifications/realtime/notification-events';

type RoleInput = Partial<RoleMutationInput>;

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly pluginRoles?: PluginRoleManagementService,
  ) {}

  async listPermissions(): Promise<RolePermission[]> {
    return this.prisma.permission.findMany({
      where: { name: { not: 'egg:approve' } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  private validateRoleInput(input: RoleInput) {
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const ids = input?.permissionIds;
    if (!/^[A-Za-z][A-Za-z0-9 _-]{2,49}$/.test(name)) {
      throw new BadRequestException(
        'Role name must be 3-50 characters (letters, numbers, spaces, _ or -)',
      );
    }
    if (name.toLowerCase() === 'owner')
      throw new BadRequestException('Owner is a reserved role name');
    if (
      !Array.isArray(ids) ||
      ids.length > 100 ||
      ids.some((id) => typeof id !== 'string' || !id.trim()) ||
      new Set(ids).size !== ids.length
    ) {
      throw new BadRequestException('Invalid permission IDs');
    }
    return { name, ids };
  }

  private async unique<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Role name already exists');
      }
      throw error;
    }
  }

  async createRole(input: RoleInput, actorId?: number) {
    const { name, ids } = this.validateRoleInput(input);
    return this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        const available = await tx.permission.findMany({
          where: { id: { in: ids }, name: { not: 'egg:approve' } },
          select: { id: true },
        });
        if (available.length !== ids.length)
          throw new BadRequestException('Unknown permission ID');
        const role = await tx.role.create({
          data: { name, permissions: { connect: ids.map((id) => ({ id })) } },
          select: {
            id: true,
            name: true,
            permissions: {
              where: { name: { not: 'egg:approve' } },
              select: { id: true, name: true },
            },
          },
        });
        if (actorId !== undefined) {
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'ROLE_CREATED',
              targetType: 'ROLE',
              targetId: role.id,
              metadata: { name, permissionIds: ids },
            },
          });
        }
        return role;
      }),
    );
  }

  async updateRole(roleId: string, input: RoleInput, actorId?: number) {
    if (!roleId?.trim()) throw new BadRequestException('Invalid role ID');
    const { name, ids } = this.validateRoleInput(input);
    const result = await this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 1)::text`;
        const role = await tx.role.findUnique({
          where: { id: roleId },
          select: { name: true },
        });
        if (!role) throw new NotFoundException('Role not found');
        if (role.name.toLowerCase() === 'owner')
          throw new BadRequestException('Cannot edit Owner role');
        if (name !== role.name)
          await this.pluginRoles?.assertMutable(tx, roleId, 'RENAME');
        const available = await tx.permission.findMany({
          where: { id: { in: ids }, name: { not: 'egg:approve' } },
          select: { id: true },
        });
        if (available.length !== ids.length)
          throw new BadRequestException('Unknown permission ID');
        const defaultSettings = await tx.rbacSettings.findUnique({
          where: { id: 1 },
          select: { defaultRoleId: true },
        });
        if (defaultSettings?.defaultRoleId === roleId && ids.length > 0) {
          throw new ConflictException(
            'Cannot grant global permissions to the default role',
          );
        }

        const updated = await tx.role.update({
          where: { id: roleId },
          data: { name, permissions: { set: ids.map((id) => ({ id })) } },
          select: {
            id: true,
            name: true,
            permissions: {
              where: { name: { not: 'egg:approve' } },
              select: { id: true, name: true },
            },
          },
        });
        if (actorId !== undefined) {
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'ROLE_UPDATED',
              targetType: 'ROLE',
              targetId: roleId,
              metadata: { previousName: role.name, name, permissionIds: ids },
            },
          });
        }
        return updated;
      }),
    );
    invalidateNotifications({ authorization: true });
    return result;
  }

  async deleteRole(roleId: string, actorId?: number): Promise<void> {
    if (!roleId?.trim()) throw new BadRequestException('Invalid role ID');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 1)::text`;
      const role = await tx.role.findUnique({
        where: { id: roleId },
        select: { name: true },
      });
      if (!role) throw new NotFoundException('Role not found');
      if (role.name.toLowerCase() === 'owner')
        throw new BadRequestException('Cannot delete Owner role');
      await this.pluginRoles?.assertMutable(tx, roleId, 'DELETE');
      const defaultSettings = await tx.rbacSettings.findUnique({
        where: { id: 1 },
        select: { defaultRoleId: true },
      });
      if (defaultSettings?.defaultRoleId === roleId) {
        throw new ConflictException(
          'Cannot delete the default role. Select another default role first',
        );
      }

      const assignments = await tx.userRole.count({ where: { roleId } });
      if (assignments > 0)
        throw new ConflictException(
          'Unassign this role from all users before deleting it',
        );
      await tx.role.delete({ where: { id: roleId } });
      if (actorId !== undefined) {
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'ROLE_DELETED',
            targetType: 'ROLE',
            targetId: roleId,
            metadata: { name: role.name },
          },
        });
      }
    });
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        permissions: {
          where: { name: { not: 'egg:approve' } },
          select: { id: true, name: true },
        },
        _count: { select: { users: true } },
      },
    });
    return this.pluginRoles ? this.pluginRoles.decorate(roles) : roles;
  }

  async getRole(roleId: string) {
    if (!roleId?.trim()) throw new BadRequestException('Invalid role ID');
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        name: true,
        permissions: {
          where: { name: { not: 'egg:approve' } },
          select: { id: true, name: true },
        },
        _count: { select: { users: true } },
      },
    });
    if (!role) throw new NotFoundException('Role not found');
    return this.pluginRoles
      ? (await this.pluginRoles.decorate([role]))[0]
      : role;
  }

  async listUserRoles(userId: number) {
    this.validateUserId(userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.userRole.findMany({
      where: { userId },
      select: {
        assignedAt: true,
        role: {
          select: {
            id: true,
            name: true,
            permissions: {
              where: { name: { not: 'egg:approve' } },
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { assignedAt: 'asc' },
    });
  }

  async assignRole(
    userId: number,
    roleId: string,
    actorId?: number,
  ): Promise<void> {
    this.validateIds(userId, roleId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        { lock_result: string }[]
      >`SELECT pg_advisory_xact_lock(847201, 1)::text AS lock_result`;
      const [user, role] = await Promise.all([
        tx.user.findUnique({ where: { id: userId }, select: { id: true } }),
        tx.role.findUnique({ where: { id: roleId }, select: { id: true } }),
      ]);
      if (!user) throw new NotFoundException('User not found');
      if (!role) throw new NotFoundException('Role not found');
      // Avoid duplicate audit entries when an existing assignment is requested again.
      const membership = await tx.userRole.findUnique({
        where: { userId_roleId: { userId, roleId } },
      });
      await tx.userRole.upsert({
        where: { userId_roleId: { userId, roleId } },
        create: { userId, roleId },
        update: {},
      });
      if (!membership && actorId !== undefined) {
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'ROLE_ASSIGNED',
            targetType: 'USER',
            targetId: String(userId),
            metadata: { roleId },
          },
        });
      }
    });
    invalidateNotifications({ userId, authorization: true });
  }

  async revokeRole(
    userId: number,
    roleId: string,
    actorId?: number,
  ): Promise<void> {
    this.validateIds(userId, roleId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        { lock_result: string }[]
      >`SELECT pg_advisory_xact_lock(847201, 1)::text AS lock_result`;
      const role = await tx.role.findUnique({ where: { id: roleId } });
      if (!role) throw new NotFoundException('Role not found');
      const membership = await tx.userRole.findUnique({
        where: { userId_roleId: { userId, roleId } },
      });
      if (!membership) throw new NotFoundException('Role assignment not found');
      const targetUser = await tx.user.findUnique({
        where: { id: userId },
        select: { isActive: true },
      });
      if (role.name === 'Owner' && targetUser?.isActive) {
        const ownerCount = await tx.userRole.count({
          where: { role: { name: 'Owner' }, user: { isActive: true } },
        });
        if (ownerCount <= 1)
          throw new BadRequestException('Cannot revoke the last Owner role');
      }
      await tx.userRole.delete({
        where: { userId_roleId: { userId, roleId } },
      });
      if (actorId !== undefined) {
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'ROLE_REVOKED',
            targetType: 'USER',
            targetId: String(userId),
            metadata: { roleId },
          },
        });
      }
    });
    invalidateNotifications({ userId, authorization: true });
  }

  private validateUserId(userId: number) {
    if (!Number.isSafeInteger(userId) || userId <= 0)
      throw new BadRequestException('Invalid user ID');
  }
  private validateIds(userId: number, roleId: string) {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !roleId?.trim())
      throw new BadRequestException('Invalid user or role ID');
  }
}
