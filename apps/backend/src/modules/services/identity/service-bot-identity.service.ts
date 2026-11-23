import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { decryptServiceEnvironment } from '../configuration/service-environment.crypto';

interface BotIdentity { name: string; platform: 'discord' | 'telegram'; avatar?: Buffer; mime?: string; version?: string }
@Injectable()
export class ServiceBotIdentityService {
  private cache = new Map<string, { expires: number; value: BotIdentity | null }>();
  constructor(private readonly prisma: PrismaService) {}
  private async fetch(url: string, authorization?: string): Promise<{ bytes: Buffer; mime: string }> {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: authorization ? { Authorization: authorization } : undefined });
    if (!response.ok || Number(response.headers.get('content-length') ?? 0) > 2 * 1024 * 1024 || !response.body) throw new Error('IDENTITY_UNAVAILABLE');
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let total = 0;
    try { while (true) { const result = await reader.read(); if (result.done) break; total += result.value.length; if (total > 2 * 1024 * 1024) throw new Error('IDENTITY_TOO_LARGE'); chunks.push(result.value); } }
    finally { await reader.cancel().catch(() => {}); }
    return { bytes: Buffer.concat(chunks), mime: response.headers.get('content-type')?.split(';')[0] ?? '' };
  }
  private async json(url: string, authorization?: string): Promise<any> { return JSON.parse((await this.fetch(url, authorization)).bytes.toString('utf8')); }
  async get(actorId: number, serviceId: string): Promise<BotIdentity | null> {
    // Recheck ownership even when an identity is cached.
    const service = await this.prisma.service.findFirst({ where: { id: serviceId, userId: actorId }, include: { category: true, eggConfiguration: true } });
    if (!service) throw new NotFoundException('Service not found');
    if (service.installStatus !== 'INSTALLED') return null;
    const platform = service.category.key === 'discord_bot' ? 'discord' : service.category.key === 'telegram_bot' ? 'telegram' : null;
    if (!platform) return null;
    const values = decryptServiceEnvironment(service.id, service.eggConfiguration?.environmentEncrypted);
    const names = platform === 'discord' ? ['DISCORD_TOKEN', 'DISCORD_BOT_TOKEN', 'BOT_TOKEN', 'TOKEN'] : ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_TOKEN', 'BOT_TOKEN', 'TOKEN'];
    const tokens = [...new Set(names.map(name => values[name]).filter(Boolean))];
    if (tokens.length !== 1) return null;
    const token = tokens[0]; const key = `${serviceId}:${createHash('sha256').update(token).digest('hex')}`;
    const cached = this.cache.get(key); if (cached && cached.expires > Date.now()) return cached.value;
    let identity: BotIdentity | null = null;
    try {
      if (platform === 'discord') {
        const user = await this.json('https://discord.com/api/v10/users/@me', `Bot ${token}`);
        if (user.bot !== true || !/^\d{1,24}$/.test(user.id) || typeof user.username !== 'string') throw new Error('INVALID_BOT');
        identity = { platform, name: user.username.slice(0, 100) };
        if (typeof user.avatar === 'string' && /^(?:a_)?[a-f0-9]{32}$/.test(user.avatar)) {
          const image = await this.fetch(`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`);
          if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(image.mime)) { identity.avatar = image.bytes; identity.mime = image.mime; }
        }
      } else {
        if (!/^\d{1,24}:[A-Za-z0-9_-]{20,128}$/.test(token)) return null;
        const base = `https://api.telegram.org/bot${token}`; const user = await this.json(`${base}/getMe`);
        if (user.ok !== true || user.result?.is_bot !== true || !Number.isSafeInteger(user.result.id)) throw new Error('INVALID_BOT');
        identity = { platform, name: String(user.result.username ?? user.result.first_name ?? '').slice(0, 100) };
        const photos = await this.json(`${base}/getUserProfilePhotos?user_id=${user.result.id}&limit=1`);
        const fileId = photos.result?.photos?.[0]?.[0]?.file_id;
        if (typeof fileId === 'string') {
          const file = await this.json(`${base}/getFile?file_id=${encodeURIComponent(fileId)}`); const path = file.result?.file_path;
          if (file.ok && typeof path === 'string' && /^[A-Za-z0-9_/-]+\.(?:jpg|jpeg|png|webp)$/.test(path) && !path.split('/').includes('..')) {
            const image = await this.fetch(`https://api.telegram.org/file/bot${token}/${path}`);
            if (['image/png', 'image/jpeg', 'image/webp'].includes(image.mime)) { identity.avatar = image.bytes; identity.mime = image.mime; }
          }
        }
      }
    } catch { /* Remote failures never expose credential-bearing URLs or response bodies. */ }
    if (identity?.avatar) identity.version = createHash('sha256').update(identity.avatar).digest('hex').slice(0, 16);
    if (this.cache.size >= 32) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { expires: Date.now() + (identity ? 300000 : 30000), value: identity });
    return identity;
  }
}
