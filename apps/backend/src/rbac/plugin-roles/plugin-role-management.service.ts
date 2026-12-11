import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PluginManagedRole } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { backendPlugins } from '@/plugins/generated';

/** Host RBAC protects role ownership supplied by reviewed plugin adapters. */
@Injectable()
export class PluginRoleManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async bindings(tx: Prisma.TransactionClient) {
    const result = [];
    for (const entry of backendPlugins)
      if (entry.roleBindings) result.push(...(await entry.roleBindings(tx)));
    return result;
  }

  async decorate<T extends { id: string }>(
    roles: T[],
  ): Promise<Array<T & { management: PluginManagedRole | null }>> {
    if (!roles.length) return [];
    const bindings = await this.prisma.$transaction((tx) => this.bindings(tx));
    return roles.map((role) => {
      const owned = bindings.find((binding) => binding.roleId === role.id);
      return {
        ...role,
        management: owned
          ? {
              pluginId: owned.pluginId,
              pluginStatus: owned.pluginStatus,
              protected: true,
            }
          : null,
      };
    });
  }

  async assertMutable(
    tx: Prisma.TransactionClient,
    roleId: string,
    operation: 'DELETE' | 'RENAME',
  ) {
    const installed = await tx.plugin.findMany({
      where: {
        type: 'INTEGRATION',
        storagePath: { startsWith: 'native/' },
        status: { in: ['INSTALLED', 'DISABLED'] },
      },
      select: { id: true },
    });
    if (
      installed.some(({ id }) => {
        const entry = backendPlugins.find(
          (plugin) => plugin.definition.manifest.id === id,
        );
        return (
          !entry ||
          (!!entry.definition.manifest.roleTemplates?.length &&
            !entry.roleBindings)
        );
      })
    )
      throw new ConflictException('PLUGIN_ROLE_OWNERSHIP_UNAVAILABLE');
    if ((await this.bindings(tx)).some((binding) => binding.roleId === roleId))
      throw new ConflictException(
        operation === 'DELETE'
          ? 'PLUGIN_ROLE_DELETE_PROTECTED'
          : 'PLUGIN_ROLE_NAME_PROTECTED',
      );
  }
}
