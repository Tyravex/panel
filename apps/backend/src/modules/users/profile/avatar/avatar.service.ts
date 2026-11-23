import { Injectable } from '@nestjs/common';
import type { AvatarResponse } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { normalizeAvatar } from './avatar-image';
@Injectable()
export class AvatarService {
  constructor(private readonly prisma: PrismaService) {}
  async upload(userId: number, body: unknown): Promise<AvatarResponse> {
    const avatar = await normalizeAvatar(body);
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatar },
      select: { id: true, avatar: true },
    });
  }
  async remove(userId: number): Promise<AvatarResponse> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatar: null },
      select: { id: true, avatar: true },
    });
  }
}
