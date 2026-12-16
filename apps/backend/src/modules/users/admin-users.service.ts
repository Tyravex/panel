import * as bcrypt from 'bcryptjs';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AdminUserService } from '@shared/types';
import { PrismaService } from '../../prisma/prisma.service';
import { createUserWithDefaultRole } from '../../rbac/create-user-with-default-role';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';

const safeUserSelect = {
  id: true,
  username: true,
  email: true,
  firstName: true,
  lastName: true,
  avatar: true,
  language: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  mfa: { select: { enabledAt: true } },
  roles: {
    select: { assignedAt: true, role: { select: { id: true, name: true } } },
  },
  _count: { select: { services: true } },
} as const;

function presentUser<T extends { mfa?: { enabledAt: Date | null } | null }>(
  user: T,
) {
  const { mfa, ...fields } = user;
  return {
    ...fields,
    ...(mfa === undefined ? {} : { twoFactorEnabled: !!mfa?.enabledAt }),
  };
}

const usernamePattern = /^[A-Za-z0-9_-]{3,32}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const namePattern = /^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u;

function validateOptionalName(value: unknown, field: string): string | null {
  if (value === null || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    value.length > 80 ||
    value.trim() !== value ||
    !namePattern.test(value)
  ) {
    throw new BadRequestException(`Invalid ${field}`);
  }

  return value;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly plugins?: PluginRuntimeService,
  ) {}

  async list(
    rawPage?: string,
    rawSearch?: string,
    rawStatus?: string,
    extensionQuery: Readonly<Record<string, unknown>> = {},
    permissions: readonly string[] = [],
  ) {
    const page = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
      throw new BadRequestException('Invalid page');
    const search = (rawSearch ?? '').trim();
    if (search.length > 100)
      throw new BadRequestException('Search must be 100 characters or fewer');
    if (rawStatus && !['active', 'disabled', 'all'].includes(rawStatus))
      throw new BadRequestException('Invalid status');
    const where: Prisma.UserWhereInput = {
      ...(rawStatus === 'active'
        ? { isActive: true }
        : rawStatus === 'disabled'
          ? { isActive: false }
          : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const limit = 20;
    if (!this.plugins && Object.keys(extensionQuery).length)
      throw new BadRequestException('UNSUPPORTED_USER_QUERY');
    const result = await this.plugins?.usersPage({
      query: extensionQuery,
      page,
      limit,
      search,
      status: rawStatus,
      permissions,
      loadUsers: async (tx, ids) =>
        (
          await tx.user.findMany({
            where: { id: { in: ids } },
            select: safeUserSelect,
          })
        ).map(presentUser),
    });
    if (result)
      return {
        ...result.metadata,
        items: result.items,
        total: result.total,
        page,
        limit,
        pages: Math.ceil(result.total / limit),
      };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: safeUserSelect,
        orderBy: { id: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      items: items.map(presentUser),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async get(id: number, permissions: readonly string[] = []) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: safeUserSelect,
    });
    if (!user) throw new NotFoundException('User not found');
    const fields = await this.plugins?.userDetail(id, permissions);
    const account = presentUser(user);
    return fields ? { ...fields, ...account } : account;
  }

  async getServices(id: number): Promise<AdminUserService[]> {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException('Invalid user ID');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const services = await this.prisma.service.findMany({
      where: {
        OR: [{ userId: id }, { members: { some: { userId: id } } }],
      },
      select: {
        id: true,
        name: true,
        userId: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return services.map((service) => ({
      id: service.id,
      name: service.name,
      access: service.userId === id ? 'Owner' : 'Member',
    }));
  }

  private validateIdentity(username: unknown, email: unknown) {
    if (typeof username !== 'string' || !usernamePattern.test(username.trim()))
      throw new BadRequestException(
        'Username must contain 3-32 letters, digits, _ or -',
      );
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !emailPattern.test(email.trim())
    )
      throw new BadRequestException('Invalid email');
    return { username: username.trim(), email: email.trim().toLowerCase() };
  }

  private async unique<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Username or email already exists');
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new ConflictException('Account changed concurrently');
      throw error;
    }
  }

  async create(
    input: {
      username?: string;
      email?: string;
      password?: string;
      firstName?: string | null;
      lastName?: string | null;
    },
    actorId?: number,
  ) {
    const identity = this.validateIdentity(input?.username, input?.email);
    if (
      typeof input?.password !== 'string' ||
      input.password.length < 12 ||
      input.password.length > 128
    )
      throw new BadRequestException('Password must be 12-128 characters');
    const password = await bcrypt.hash(input.password, 12);
    const names: {
      firstName?: string | null;
      lastName?: string | null;
    } = {};

    if (Object.prototype.hasOwnProperty.call(input, 'firstName')) {
      names.firstName = validateOptionalName(input.firstName, 'firstName');
    }

    if (Object.prototype.hasOwnProperty.call(input, 'lastName')) {
      names.lastName = validateOptionalName(input.lastName, 'lastName');
    }
    return this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        const user = await createUserWithDefaultRole(
          tx,
          { ...identity, ...names, password },
          safeUserSelect,
        );
        if (actorId !== undefined) {
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'USER_CREATED',
              targetType: 'USER',
              targetId: String(user.id),
              metadata: { username: identity.username },
            },
          });
        }
        return presentUser(user);
      }),
    );
  }

  async update(
    id: number,
    input: {
      username?: string;
      email?: string;
      firstName?: string | null;
      lastName?: string | null;
    },
    actorId?: number,
  ) {
    if (!Number.isSafeInteger(id) || id <= 0)
      throw new BadRequestException('Invalid user ID');
    const identity = this.validateIdentity(input?.username, input?.email);
    const names: {
      firstName?: string | null;
      lastName?: string | null;
    } = {};

    if (Object.prototype.hasOwnProperty.call(input, 'firstName')) {
      names.firstName = validateOptionalName(input.firstName, 'firstName');
    }

    if (Object.prototype.hasOwnProperty.call(input, 'lastName')) {
      names.lastName = validateOptionalName(input.lastName, 'lastName');
    }
    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true },
    });
    if (!existing) throw new NotFoundException('User not found');
    return this.unique(() =>
      this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id, email: existing.email },
          data: {
            ...identity,
            ...names,
            ...(existing.email !== identity.email
              ? { emailVerifiedAt: null }
              : {}),
          },
          select: safeUserSelect,
        });
        if (actorId !== undefined) {
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'USER_UPDATED',
              targetType: 'USER',
              targetId: String(id),
              metadata: { username: identity.username },
            },
          });
        }
        return presentUser(user);
      }),
    );
  }

  async setActive(id: number, isActive: unknown, actorId: number) {
    if (!Number.isSafeInteger(id) || id <= 0 || typeof isActive !== 'boolean')
      throw new BadRequestException('Invalid user status');
    if (!isActive && id === actorId)
      throw new BadRequestException('Cannot disable your own account');
    return this.prisma.$transaction(async (tx) => {
      // Same advisory lock as RBAC Owner membership changes prevents concurrent last-Owner removal.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 1)::text`;
      const target = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          isActive: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      });
      if (!target) throw new NotFoundException('User not found');
      if (
        !isActive &&
        target.isActive &&
        target.roles.some(({ role }) => role.name === 'Owner')
      ) {
        const activeOwners = await tx.user.count({
          where: {
            isActive: true,
            roles: { some: { role: { name: 'Owner' } } },
          },
        });
        if (activeOwners <= 1)
          throw new ConflictException('Cannot disable the last active Owner');
      }
      const user = await tx.user.update({
        where: { id },
        data: { isActive },
        select: safeUserSelect,
      });
      if (!isActive) {
        // Revocation is committed atomically with account deactivation.
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (target.isActive !== isActive) {
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: isActive ? 'USER_ENABLED' : 'USER_DISABLED',
            targetType: 'USER',
            targetId: String(id),
          },
        });
      }
      return presentUser(user);
    });
  }
}
