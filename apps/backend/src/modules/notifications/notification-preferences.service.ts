import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { NotificationPreferences } from '@shared/types';

@Injectable()
export class NotificationPreferencesService {
  constructor(private readonly prisma: PrismaService) {}
  // The authenticated user ID owns this namespace; clients never supply setting keys.
  private key(userId: number) { return `user:${userId}:notifications:success`; }
  async get(userId: number): Promise<NotificationPreferences> {
    const row = await this.prisma.panelSetting.findUnique({ where: { key: this.key(userId) } });
    return { showSuccess: row?.booleanValue ?? true };
  }
  async save(userId: number, showSuccess: boolean): Promise<NotificationPreferences> {
    await this.prisma.panelSetting.upsert({ where: { key: this.key(userId) }, create: { key: this.key(userId), booleanValue: showSuccess }, update: { booleanValue: showSuccess } });
    return { showSuccess };
  }
}
