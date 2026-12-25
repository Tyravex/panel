import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { AdminUsersController } from '@/modules/users/admin-users.controller';
import { AdminUsersService } from '@/modules/users/admin-users.service';
import { AuthController } from '../../auth.controller';
import { AuthService } from '../../auth.service';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RegistrationRateLimitGuard } from '../../guards/registration-rate-limit.guard';
import { RegistrationRateLimitStore } from '../../registration-rate-limit.store';
import { RegistrationSettingsController } from '../../registration-settings.controller';
import { RegistrationSettingsService } from '../../registration-settings.service';
import { JwtStrategy } from '../../strategies/jwt.strategy';

const key = 'registrationEnabled';

/** Real HTTP/auth/persistence harness; all fixture writes require isolated database URLs. */
export class RegistrationSecurityHarness {
  readonly prefix = `rct_${randomUUID().slice(0, 8)}_`;
  readonly password = 'Contract-Test-Password-2026!';
  readonly db: PrismaService;
  readonly redisUrl: string;
  app!: INestApplication<import('node:http').Server>;
  adminId = 0;
  adminCookie = '';
  readerCookie = '';
  defaultRoleId = '';
  private sequence = 0;
  private readonly roleIds: string[] = [];
  private readonly actorIds: number[] = [];
  private previousSetting?: { booleanValue: boolean } | null;
  private previousRbac?: { defaultRoleId: string } | null;
  private readonly accessSecret = randomUUID();
  private readonly oldAccessSecret = process.env.JWT_SECRET;
  private readonly oldRefreshSecret = process.env.JWT_REFRESH_SECRET;

  constructor() {
    const databaseUrl = requireIntegrationDatabase();
    if (process.env.DATABASE_URL !== databaseUrl)
      throw new Error(
        'Contract harness requires DATABASE_URL to match the isolated test database.',
      );
    const redis = new URL(process.env.REDIS_TEST_URL ?? '');
    if (
      process.env.TYRAVEX_TEST_REDIS_ACTIVE !== '1' ||
      redis.protocol !== 'redis:' ||
      redis.hostname !== '127.0.0.1' ||
      redis.pathname !== '/15'
    ) {
      throw new Error(
        'Contract harness requires the disposable test Redis on database 15.',
      );
    }
    this.redisUrl = redis.toString();
    this.db = new PrismaService();
  }

  async initialize() {
    process.env.JWT_SECRET = this.accessSecret;
    process.env.JWT_REFRESH_SECRET = randomUUID();
    await this.db.$connect();
    this.previousSetting = await this.db.panelSetting.findUnique({
      where: { key },
      select: { booleanValue: true },
    });
    this.previousRbac = await this.db.rbacSettings.findUnique({
      where: { id: 1 },
      select: { defaultRoleId: true },
    });
    for (const name of ['user:manage', 'user:create', 'user:read'])
      await this.db.permission.upsert({
        where: { name },
        create: { name },
        update: {},
      });
    const createRole = async (suffix: string, permissions: string[]) => {
      const role = await this.db.role.create({
        data: {
          name: this.prefix + suffix,
          permissions: { connect: permissions.map((name) => ({ name })) },
        },
      });
      this.roleIds.push(role.id);
      return role.id;
    };
    this.defaultRoleId = await createRole('user', []);
    const adminRole = await createRole('admin', ['user:manage', 'user:create']);
    const readerRole = await createRole('reader', ['user:read']);
    await this.db.rbacSettings.upsert({
      where: { id: 1 },
      create: { id: 1, defaultRoleId: this.defaultRoleId },
      update: { defaultRoleId: this.defaultRoleId },
    });
    const password = await bcrypt.hash(this.password, 4);
    for (const [suffix, roleId] of [
      ['admin', adminRole],
      ['reader', readerRole],
    ]) {
      const user = await this.db.user.create({
        data: {
          username: this.prefix + suffix,
          email: `${this.prefix}${suffix}@example.invalid`,
          password,
          roles: { create: { roleId } },
        },
      });
      this.actorIds.push(user.id);
      if (suffix === 'admin') this.adminId = user.id;
    }
    await this.startApp();
    this.adminCookie = await this.login(this.prefix + 'admin');
    this.readerCookie = await this.login(this.prefix + 'reader');
  }

  private async startApp() {
    const module = await Test.createTestingModule({
      imports: [
        PassportModule.register({ session: false }),
        JwtModule.register({
          secret: this.accessSecret,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [
        AuthController,
        RegistrationSettingsController,
        AdminUsersController,
      ],
      providers: [
        PrismaService,
        AuthService,
        RegistrationSettingsService,
        AdminUsersService,
        JwtStrategy,
        JwtAuthGuard,
        PermissionsGuard,
        RegistrationRateLimitGuard,
        RegistrationRateLimitStore,
        NotificationsGateway,
        {
          provide: ConfigService,
          useValue: new ConfigService({ REDIS_URL: this.redisUrl }),
        },
      ],
    }).compile();
    this.app = module.createNestApplication();
    // The failure-injection scenario intentionally raises a database error through HTTP.
    this.app.useLogger(false);
    this.app.use(cookieParser());
    this.app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await this.app.init();
  }

  private async login(username: string) {
    const response = await request(this.app.getHttpServer())
      .post('/auth/login')
      .send({ usernameOrEmail: username, password: this.password })
      .expect(201);
    const cookies = response.headers['set-cookie'] as unknown;
    if (
      !Array.isArray(cookies) ||
      !cookies.every((value) => typeof value === 'string')
    )
      throw new Error('Real login did not issue session cookies.');
    return cookies.map((value) => value.split(';')[0]).join('; ');
  }

  async restart() {
    await this.app.close();
    await this.startApp();
  }

  async reset() {
    await this.db.panelSetting.deleteMany({ where: { key } });
    await this.db.adminAuditLog.deleteMany({
      where: { actorId: this.adminId },
    });
  }

  registration() {
    const username = `${this.prefix}public_${++this.sequence}`;
    return {
      username,
      email: `${username}@example.invalid`,
      password: this.password,
    };
  }

  auditWhere() {
    return {
      actorId: this.adminId,
      action: 'REGISTRATION_SETTING_CHANGED',
      targetType: 'PANEL_SETTING',
      targetId: key,
    };
  }

  async close() {
    try {
      await this.app?.close();
      if (this.previousSetting !== undefined) {
        if (this.previousSetting)
          await this.db.panelSetting.upsert({
            where: { key },
            create: { key, booleanValue: this.previousSetting.booleanValue },
            update: { booleanValue: this.previousSetting.booleanValue },
          });
        else await this.db.panelSetting.deleteMany({ where: { key } });
      }
      if (this.previousRbac !== undefined) {
        if (this.previousRbac)
          await this.db.rbacSettings.update({
            where: { id: 1 },
            data: { defaultRoleId: this.previousRbac.defaultRoleId },
          });
        else await this.db.rbacSettings.deleteMany({ where: { id: 1 } });
      }
      if (this.actorIds.length)
        await this.db.adminAuditLog.deleteMany({
          where: { actorId: { in: this.actorIds } },
        });
      await this.db.panelSetting.deleteMany({
        where: { key: this.prefix + 'private' },
      });
      await this.db.user.deleteMany({
        where: { username: { startsWith: this.prefix } },
      });
      if (this.roleIds.length)
        await this.db.role.deleteMany({ where: { id: { in: this.roleIds } } });
    } finally {
      await this.db.$disconnect();
      if (this.oldAccessSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = this.oldAccessSecret;
      if (this.oldRefreshSecret === undefined)
        delete process.env.JWT_REFRESH_SECRET;
      else process.env.JWT_REFRESH_SECRET = this.oldRefreshSecret;
    }
  }
}
