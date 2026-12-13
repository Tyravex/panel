import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { PanelUpdateCheckHistory } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class PanelUpdateHistoryService {
  private readonly logger = new Logger(PanelUpdateHistoryService.name);
  constructor(private readonly prisma: PrismaService) {}
  async record(value: Omit<PanelUpdateCheckHistory, 'id' | 'createdAt'>) {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          action: 'PANEL_UPDATE_CHECKED',
          targetType: 'PANEL_SETTING',
          targetId: 'panel-updates',
          metadata: { ...value },
        },
      });
    } catch {
      this.logger.warn('Panel update check history could not be recorded.');
    }
  }
  async list(page = 1): Promise<PanelUpdateCheckHistory[]> {
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('INVALID_PAGE');
    const rows = await this.prisma.adminAuditLog.findMany({
      where: {
        action: 'PANEL_UPDATE_CHECKED',
        targetType: 'PANEL_SETTING',
        targetId: 'panel-updates',
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * 20,
      take: 20,
      select: { id: true, createdAt: true, metadata: true },
    });
    return rows.map((row) => {
      const data = (row.metadata ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        result: data.result === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
        channel: data.channel === 'testing' ? 'testing' : 'stable',
        version: typeof data.version === 'string' ? data.version : null,
        error: typeof data.error === 'string' ? data.error : null,
      };
    });
  }
}
