import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { createDefaultPanelFooterLinks } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { initializeRbacV2Transaction } from '@/rbac/rbac-v2.initializer';
import { setupInput } from './setup.input';
import { isFreshInstallation, SETUP_LOCK } from './setup-state';
import { SetupChecksService } from './setup-checks.service';
import { setupPreferences } from './setup-preferences';
import { TYRAVEX_EGGS_INDEX } from '../eggs/catalog/egg-source';

@Injectable()
export class SetupService {
  private finish!: () => void;
  readonly finished = new Promise<void>((resolve) => {
    this.finish = resolve;
  });
  constructor(
    private readonly db: PrismaService,
    private readonly checks: SetupChecksService,
  ) {}
  signalFinished() {
    this.finish();
  }
  async status() {
    return {
      required: await isFreshInstallation(this.db),
      ready: false,
      defaultLanguage: 'en' as const,
      timeZone: 'UTC',
    };
  }
  /** Commit the initial Owner, RBAC and panel settings together; a failed setup must remain retryable. */
  async complete(body: unknown) {
    const input = setupInput(body);
    if (!(await this.checks.check()).ready)
      throw new ServiceUnavailableException('SETUP_CHECKS_FAILED');
    const password = await hash(input.owner.password, 12);
    await this.db.$transaction(
      async (tx) => {
        // The freshness check must run inside the lock: two browsers may submit setup simultaneously.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${SETUP_LOCK}::integer, 1)::text`;
        if (!(await isFreshInstallation(tx)))
          throw new ConflictException('SETUP_ALREADY_COMPLETED');
        await initializeRbacV2Transaction(tx);
        const role = await tx.role.findUniqueOrThrow({
          where: { name: 'Owner' },
          select: { id: true },
        });
        const owner = await tx.user.create({
          data: {
            ...input.owner,
            password,
            language: input.language,
            email: input.owner.email.toLowerCase(),
            roles: { create: { roleId: role.id } },
          },
          select: { id: true },
        });
        await tx.panelBrandingSettings.create({
          data: {
            id: 1,
            panelName: input.panelName,
            shortName: [...input.panelName].slice(0, 24).join(''),
            footerLinks: createDefaultPanelFooterLinks().map((link) => ({
              ...link,
            })),
          },
        });
        await tx.panelSetting.upsert({
          where: { key: 'registrationEnabled' },
          create: {
            key: 'registrationEnabled',
            booleanValue: input.registrationEnabled,
          },
          update: { booleanValue: input.registrationEnabled },
        });
        for (const language of [
          { code: 'en', name: 'English', isFallback: true },
          { code: 'pl', name: 'Polski', isFallback: false },
        ]) {
          await tx.language.upsert({
            where: { code: language.code },
            update: {},
            create: {
              code: language.code,
              name: language.name,
              isBuiltIn: true,
              isEnabled: true,
              isFallback: language.isFallback,
            },
          });
        }
        for (const [key, name] of [
          ['server', 'Game Servers'],
          ['discord_bot', 'Discord Bots'],
          ['telegram_bot', 'Telegram Bots'],
          ['other', 'Other Services'],
        ]) {
          await tx.serviceCategory.upsert({
            where: { key },
            update: {},
            create: { key, name },
          });
        }
        await tx.panelInstallation.create({
          data: {
            id: 1,
            defaultLanguage: input.language,
            timeZone: input.timeZone,
            onboarding: {
              revision: 1,
              preferences: { ...setupPreferences(input.preferences) },
              items: [],
              completed: false,
            },
          },
        });
        await tx.eggRepository.upsert({
          where: { url: TYRAVEX_EGGS_INDEX },
          update: {},
          create: {
            name: 'Tyravex Official',
            url: TYRAVEX_EGGS_INDEX,
            isOfficial: true,
            status: 'ENABLED',
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: owner.id,
            action: 'SYSTEM_CONFIGURATION_UPDATED',
            targetType: 'PANEL',
            targetId: '1',
            metadata: {
              section: 'installation',
              setupCompleted: true,
              language: input.language,
              timeZone: input.timeZone,
            },
          },
        });
      },
      { timeout: 60_000 },
    );
    return { completed: true };
  }
}
