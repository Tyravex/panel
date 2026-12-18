import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  PanelBrandingHistoryPage,
  PanelBrandingHistoryReason,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { BrandingService } from '../branding.service';
import { presentBranding } from '../branding-presentation';
import {
  brandingHistoryId,
  brandingHistoryQuery,
  brandingRestoreToken,
} from './branding-history.input';

const historySelection = {
  id: true,
  actorId: true,
  reason: true,
  restoredFromId: true,
  panelName: true,
  shortName: true,
  logoHash: true,
  iconHash: true,
  loginBackgroundHash: true,
  loginBackgroundDim: true,
  footerLinks: true,
  brandingUpdatedAt: true,
  createdAt: true,
} as const;

function rethrowHistoryError(error: unknown): never {
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    ['P2021', 'P2022'].includes(String(error.code))
  )
    throw new ServiceUnavailableException('BRANDING_MIGRATION_REQUIRED');
  throw error;
}

@Injectable()
export class BrandingHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branding: BrandingService,
  ) {}

  async list(
    query: Record<string, unknown>,
  ): Promise<PanelBrandingHistoryPage> {
    const { cursor, limit } = brandingHistoryQuery(query);
    try {
      const after = cursor
        ? await this.prisma.panelBrandingHistory.findUnique({
            where: { id: cursor },
            select: { id: true, createdAt: true },
          })
        : null;
      if (cursor && !after)
        throw new BadRequestException('INVALID_BRANDING_HISTORY');
      const [current, rows] = await Promise.all([
        this.prisma.panelBrandingSettings.findUnique({
          where: { id: 1 },
          select: { updatedAt: true },
        }),
        this.prisma.panelBrandingHistory.findMany({
          where: after
            ? {
                OR: [
                  { createdAt: { lt: after.createdAt } },
                  { createdAt: after.createdAt, id: { lt: after.id } },
                ],
              }
            : undefined,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          select: historySelection,
        }),
      ]);
      const page = rows.slice(0, limit);
      return {
        items: page.map((row) => ({
          id: row.id,
          actorId: row.actorId,
          reason: row.reason as PanelBrandingHistoryReason,
          restoredFromId: row.restoredFromId,
          createdAt: row.createdAt.toISOString(),
          branding: presentBranding({
            ...row,
            updatedAt: row.brandingUpdatedAt,
          }),
          isCurrent:
            (row.brandingUpdatedAt?.getTime() ?? null) ===
            (current?.updatedAt.getTime() ?? null),
        })),
        nextCursor: rows.length > limit ? page[page.length - 1].id : null,
        currentUpdatedAt: current?.updatedAt.toISOString() ?? null,
      };
    } catch (error) {
      rethrowHistoryError(error);
    }
  }

  async restore(id: string, input: unknown, actorId: number) {
    brandingHistoryId(id);
    const expectedUpdatedAt = brandingRestoreToken(input);
    try {
      const row = await this.prisma.panelBrandingHistory.findUnique({
        where: { id },
        select: historySelection,
      });
      if (!row) throw new NotFoundException('BRANDING_HISTORY_NOT_FOUND');
      return await this.branding.update(
        {
          panelName: row.panelName,
          shortName: row.shortName,
          logoHash: row.logoHash,
          iconHash: row.iconHash,
          loginBackgroundHash: row.loginBackgroundHash,
          loginBackgroundDim: row.loginBackgroundDim,
          footerLinks: row.footerLinks,
          expectedUpdatedAt,
        },
        actorId,
        id,
      );
    } catch (error) {
      rethrowHistoryError(error);
    }
  }
}
