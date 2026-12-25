import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { ServiceAppearancePreferences } from '@shared/types';

const booleans = [
  'showResources',
  'compact',
  'advanced',
  'autoScroll',
  'wrapLines',
  'timestamps',
];
export function validateServiceAppearance(
  value: unknown,
): ServiceAppearancePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('INVALID_SERVICE_APPEARANCE');
  const fields = value as Record<string, unknown>;
  if (
    Object.keys(fields).length !== 8 ||
    Object.keys(fields).some(
      (key) => !['navigation', 'fontSize', ...booleans].includes(key),
    ) ||
    !['side', 'top'].includes(String(fields.navigation)) ||
    ![12, 14, 16].includes(fields.fontSize as number) ||
    booleans.some((key) => typeof fields[key] !== 'boolean')
  )
    throw new BadRequestException('INVALID_SERVICE_APPEARANCE');
  return {
    navigation: fields.navigation as ServiceAppearancePreferences['navigation'],
    fontSize: fields.fontSize as ServiceAppearancePreferences['fontSize'],
    showResources: fields.showResources as boolean,
    compact: fields.compact as boolean,
    advanced: fields.advanced as boolean,
    autoScroll: fields.autoScroll as boolean,
    wrapLines: fields.wrapLines as boolean,
    timestamps: fields.timestamps as boolean,
  };
}
@Injectable()
export class ServiceAppearanceService {
  constructor(private readonly prisma: PrismaService) {}
  async get(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { serviceAppearance: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return { preferences: user.serviceAppearance };
  }
  async save(userId: number, body: unknown) {
    const preferences = validateServiceAppearance(body);
    await this.prisma.user.update({
      where: { id: userId },
      data: { serviceAppearance: preferences },
      select: { id: true },
    });
    return { preferences };
  }
}
