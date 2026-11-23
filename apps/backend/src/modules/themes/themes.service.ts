import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import {
  baseThemeTokens,
  CORE_THEME_ID,
  validateThemeTokens,
} from './theme-tokens';

@Injectable()
export class ThemesService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly published = {
    isEnabled: true,
    OR: [{ pluginId: null }, { plugin: { status: 'INSTALLED' as const } }],
  };

  async defaultTheme() {
    const settings = await this.prisma.themeSettings.findUnique({
      where: { id: 1 },
    });
    const theme = settings?.defaultThemeId
      ? await this.prisma.panelTheme.findFirst({
          where: { id: settings.defaultThemeId, ...this.published },
        })
      : null;
    return (
      theme ?? { id: CORE_THEME_ID, name: 'Tyravex', tokens: baseThemeTokens }
    );
  }

  async available(userId: number) {
    const [themes, user, defaultTheme] = await Promise.all([
      this.prisma.panelTheme.findMany({
        where: { ...this.published, userSelectable: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { selectedThemeId: true },
      }),
      this.defaultTheme(),
    ]);
    return {
      themes,
      selectedThemeId: user.selectedThemeId,
      effective:
        themes.find((theme) => theme.id === user.selectedThemeId) ??
        defaultTheme,
      defaultTheme,
    };
  }

  async select(userId: number, input: unknown) {
    const body = input as Record<string, unknown>;
    if (
      !body ||
      Object.keys(body).some((key) => key !== 'themeId') ||
      !(body.themeId === null || typeof body.themeId === 'string')
    )
      throw new BadRequestException('INVALID_THEME_SELECTION');
    if (
      body.themeId !== null &&
      !(await this.prisma.panelTheme.findFirst({
        where: { id: body.themeId, ...this.published, userSelectable: true },
      }))
    )
      throw new BadRequestException('THEME_NOT_AVAILABLE');
    await this.prisma.user.update({
      where: { id: userId },
      data: { selectedThemeId: body.themeId as string | null },
    });
    return this.available(userId);
  }

  list() {
    return this.prisma.panelTheme.findMany({
      orderBy: [{ source: 'asc' }, { name: 'asc' }],
    });
  }

  async save(id: string | null, input: unknown, actorId: number) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadRequestException('INVALID_THEME');
    const body = input as Record<string, unknown>;
    if (
      Object.keys(body).some(
        (key) =>
          ![
            'name',
            'description',
            'tokens',
            'isEnabled',
            'userSelectable',
            'version',
          ].includes(key),
      ) ||
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      body.name.length > 100 ||
      typeof body.isEnabled !== 'boolean' ||
      typeof body.userSelectable !== 'boolean' ||
      (body.description !== undefined &&
        (typeof body.description !== 'string' || body.description.length > 500))
    )
      throw new BadRequestException('INVALID_THEME');
    const tokens = validateThemeTokens(body.tokens);
    const data = {
      name: body.name.trim(),
      description: body.description as string | undefined,
      tokens: tokens as Prisma.InputJsonValue,
      isEnabled: body.isEnabled,
      userSelectable: body.userSelectable,
    };
    if (!id)
      return this.prisma.$transaction(async (tx) => {
        const theme = await tx.panelTheme.create({
          data: { ...data, key: `custom.${randomUUID()}`, source: 'CUSTOM' },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'THEME_CREATED',
            targetType: 'PANEL_THEME',
            targetId: theme.id,
          },
        });
        return theme;
      });
    const old = await this.prisma.panelTheme.findUnique({ where: { id } });
    if (!old) throw new NotFoundException();
    if (old.id === CORE_THEME_ID && (!data.isEnabled || !data.userSelectable))
      throw new BadRequestException('CORE_THEME_REQUIRED');
    if (
      old.source !== 'CUSTOM' &&
      JSON.stringify(validateThemeTokens(old.tokens)) !== JSON.stringify(tokens)
    )
      throw new BadRequestException('CLONE_BUILTIN_THEME_TO_EDIT');
    if (body.version !== old.version)
      throw new ConflictException('THEME_VERSION_CONFLICT');
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.panelTheme.updateMany({
        where: { id, version: old.version },
        data: { ...data, version: { increment: 1 } },
      });
      if (!result.count) throw new ConflictException('THEME_VERSION_CONFLICT');
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'THEME_UPDATED',
          targetType: 'PANEL_THEME',
          targetId: id,
          metadata: {
            isEnabled: data.isEnabled,
            userSelectable: data.userSelectable,
          },
        },
      });
      return tx.panelTheme.findUniqueOrThrow({ where: { id } });
    });
  }

  async setDefault(id: string, actorId: number) {
    if (
      !(await this.prisma.panelTheme.findFirst({
        where: { id, ...this.published },
      }))
    )
      throw new BadRequestException('THEME_NOT_AVAILABLE');
    await this.prisma.$transaction(async (tx) => {
      await tx.themeSettings.upsert({
        where: { id: 1 },
        create: { id: 1, defaultThemeId: id },
        update: { defaultThemeId: id },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'THEME_DEFAULT_CHANGED',
          targetType: 'PANEL_THEME',
          targetId: id,
        },
      });
    });
    return this.defaultTheme();
  }
}
