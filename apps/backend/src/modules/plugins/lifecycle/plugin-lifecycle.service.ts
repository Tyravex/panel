import {
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '@/prisma/prisma.service';

type StablePluginStatus = 'INSTALLED' | 'DISABLED';

@Injectable()
export class PluginLifecycleService {
    constructor(
        private readonly prisma: PrismaService,
    ) { }

    enable(id: string, actorId: number) {
        return this.changeStatus(id, 'INSTALLED', actorId);
    }

    disable(id: string, actorId: number) {
        return this.changeStatus(id, 'DISABLED', actorId);
    }

    private async changeStatus(
        id: string,
        targetStatus: StablePluginStatus,
        actorId: number,
    ) {
        if (!Number.isSafeInteger(actorId) || actorId <= 0) {
            throw new ConflictException(
                'A valid administrator identity is required.',
            );
        }

        return this.prisma.$transaction(async (tx) => {
            const plugin = await tx.plugin.findUnique({
                where: { id },
                select: {
                    id: true,
                    type: true,
                    version: true,
                    status: true,
                    storagePath: true,
                },
            });

            if (!plugin) {
                throw new NotFoundException(
                    'Plugin not found.',
                );
            }

            if (
                plugin.status !== 'INSTALLED' &&
                plugin.status !== 'DISABLED'
            ) {
                throw new ConflictException(
                    'Plugin cannot be changed in its current state.',
                );
            }

            if (plugin.status === targetStatus) {
                throw new ConflictException(
                    targetStatus === 'INSTALLED'
                        ? 'Plugin is already enabled.'
                        : 'Plugin is already disabled.',
                );
            }

            const updated = await tx.plugin.updateMany({
                where: {
                    id,
                    status: plugin.status,
                },
                data: {
                    status: targetStatus,
                },
            });

            if (updated.count !== 1) {
                throw new ConflictException(
                    'Plugin was modified concurrently.',
                );
            }

            if (id === 'tyravex.support-center' && plugin.type === 'INTEGRATION' && plugin.storagePath === 'native/tyravex.support-center' && targetStatus === 'DISABLED') {
                // Disabling access must remain effective after the plugin is enabled again.
                await tx.$executeRaw`UPDATE plugin_support_center.grants SET status = 'REVOKED' WHERE status IN ('PENDING', 'ACTIVE')`;
            }

            if (plugin.type === 'LANGUAGE') {
                const updatedLanguages =
                    await tx.language.updateMany({
                        where: {
                            pluginId: id,
                            isBuiltIn: false,
                        },
                        data: {
                            isEnabled:
                                targetStatus === 'INSTALLED',
                        },
                    });

                if (updatedLanguages.count !== 1) {
                    throw new ConflictException(
                        'Plugin language registration is missing or inconsistent.',
                    );
                }
            }

            await tx.adminAuditLog.create({
                data: {
                    actorId,
                    action:
                        targetStatus === 'INSTALLED'
                            ? 'plugin.enabled'
                            : 'plugin.disabled',
                    targetType: 'Plugin',
                    targetId: id,
                    metadata: {
                        version: plugin.version,
                        previousStatus: plugin.status,
                        newStatus: targetStatus,
                    },
                },
            });

            return tx.plugin.findUniqueOrThrow({
                where: { id },
                select: {
                    id: true,
                    type: true,
                    version: true,
                    status: true,
                    sourceRepository: true,
                    installedAt: true,
                    updatedAt: true,
                },
            });
        });
    }
}
