import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { invalidateNotifications } from '@/modules/notifications/realtime/notification-events';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';
import { assertDelegatable } from './delegation.policy';
import type { Prisma } from '@prisma/client';

type Invitation = {
  id: string;
  serviceId: string;
  userId: number;
  inviterId: number;
  ownerId: number;
  permissions: string[];
  expiresAt: Date;
  createdAt: Date;
  acceptedAt: Date | null;
};
@Injectable()
export class ServiceMembersService {
  constructor(private readonly prisma: PrismaService) {}
  private async lock(
    tx: Prisma.TransactionClient,
    actorId: number,
    serviceId: string,
  ) {
    const locked = await tx.$queryRaw<
      Array<{ id: string }>
    >`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
    if (!locked.length) throw new NotFoundException('Service not found');
    return resolveServiceAccess(
      tx,
      actorId,
      serviceId,
      'service:members:manage',
    );
  }
  private async audit(
    tx: Prisma.TransactionClient,
    actorId: number,
    serviceId: string,
    action: string,
    userId: number,
  ) {
    await tx.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType: 'SERVICE',
        targetId: serviceId,
        metadata: { userId },
      },
    });
  }
  async list(actorId: number, serviceId: string) {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:members:view',
    );
    const members = await this.prisma.serviceMember.findMany({
      where: { serviceId },
      select: {
        userId: true,
        permissions: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:members:view',
    );
    return members;
  }
  async add(
    actorId: number,
    serviceId: string,
    userId: number,
    permissions: string[],
  ) {
    const committed = await this.prisma.$transaction(async (tx) => {
      const access = await this.lock(tx, actorId, serviceId);
      assertDelegatable(access, permissions);
      if (userId === access.ownerId || userId === actorId)
        throw new BadRequestException('SERVICE_MEMBER_OWNER');
      if (
        !(await tx.user.findFirst({
          where: { id: userId, isActive: true },
          select: { id: true },
        }))
      )
        throw new NotFoundException('User not found');
      if (
        await tx.serviceMember.findUnique({
          where: { serviceId_userId: { serviceId, userId } },
        })
      )
        throw new ConflictException('SERVICE_MEMBER_EXISTS');
      const member = await tx.serviceMember.create({
        data: { serviceId, userId, permissions },
        select: {
          userId: true,
          permissions: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      await this.audit(tx, actorId, serviceId, 'SERVICE_MEMBER_ADDED', userId);
      return member;
    });
    // Notify only after commit; refresh both service visibility and aggregate counts.
    invalidateNotifications({ userId: userId, authorization: true });
    return committed;
  }
  async update(
    actorId: number,
    serviceId: string,
    userId: number,
    permissions: string[],
  ) {
    const committed = await this.prisma.$transaction(async (tx) => {
      const access = await this.lock(tx, actorId, serviceId);
      const member = await tx.serviceMember.findUnique({
        where: { serviceId_userId: { serviceId, userId } },
      });
      if (!member) throw new NotFoundException('Service member not found');
      if (actorId === userId)
        throw new BadRequestException('SERVICE_MEMBER_SELF_CHANGE');
      assertDelegatable(access, permissions, member.permissions);
      const result = await tx.serviceMember.update({
        where: { id: member.id },
        data: { permissions },
        select: {
          userId: true,
          permissions: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_MEMBER_UPDATED',
        userId,
      );
      return result;
    });
    // Notify only after commit; refresh both service visibility and aggregate counts.
    invalidateNotifications({ userId: userId, authorization: true });
    return committed;
  }
  async remove(actorId: number, serviceId: string, userId: number) {
    const committed = await this.prisma.$transaction(async (tx) => {
      const access = await this.lock(tx, actorId, serviceId);
      const member = await tx.serviceMember.findUnique({
        where: { serviceId_userId: { serviceId, userId } },
      });
      if (!member) throw new NotFoundException('Service member not found');
      if (actorId === userId)
        throw new BadRequestException('SERVICE_MEMBER_SELF_CHANGE');
      assertDelegatable(access, ['service:view'], member.permissions);
      await tx.serviceMember.delete({ where: { id: member.id } });
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_MEMBER_REMOVED',
        userId,
      );
      return { removed: true };
    });
    // Notify only after commit; refresh both service visibility and aggregate counts.
    invalidateNotifications({ userId: userId, authorization: true });
    return committed;
  }
  private async schema() {
    const rows = await this.prisma.$queryRaw<
      Array<{ ready: boolean }>
    >`SELECT to_regclass('public."ServiceInvitation"') IS NOT NULL AS ready`;
    if (!rows[0]?.ready)
      throw new ServiceUnavailableException(
        'SERVICE_MEMBERS_MIGRATION_REQUIRED',
      );
  }
  async invite(
    actorId: number,
    serviceId: string,
    username: string,
    permissions: string[],
  ) {
    await this.schema();
    return this.prisma.$transaction(async (tx) => {
      const access = await this.lock(tx, actorId, serviceId);
      assertDelegatable(access, permissions);
      const user = await tx.user.findFirst({
        where: { username, isActive: true },
        select: { id: true },
      });
      if (!user || user.id === actorId || user.id === access.ownerId)
        throw new BadRequestException('SERVICE_INVITATION_INVALID_USER');
      if (
        await tx.serviceMember.findUnique({
          where: { serviceId_userId: { serviceId, userId: user.id } },
        })
      )
        throw new ConflictException('SERVICE_MEMBER_EXISTS');
      const id = randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 86400000);
      await tx.$executeRaw`DELETE FROM "ServiceInvitation" WHERE "serviceId" = ${serviceId} AND "userId" = ${user.id} AND "acceptedAt" IS NULL`;
      await tx.$executeRaw`INSERT INTO "ServiceInvitation" ("id", "serviceId", "userId", "inviterId", "ownerId", "permissions", "expiresAt") VALUES (${id}, ${serviceId}, ${user.id}, ${actorId}, ${access.ownerId}, ${permissions}::text[], ${expiresAt})`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_INVITATION_CREATED',
        user.id,
      );
      return { id, serviceId, username, permissions, expiresAt };
    });
  }
  async invitations(actorId: number, serviceId?: string) {
    await this.schema();
    if (serviceId) {
      await resolveServiceAccess(
        this.prisma,
        actorId,
        serviceId,
        'service:members:view',
      );
      const invitations = await this.prisma
        .$queryRaw`SELECT i."id", i."serviceId", u."username", i."permissions", i."expiresAt", i."createdAt" FROM "ServiceInvitation" i JOIN "User" u ON u."id" = i."userId" WHERE i."serviceId" = ${serviceId} AND i."acceptedAt" IS NULL AND i."expiresAt" > now() ORDER BY i."createdAt" DESC`;
      await resolveServiceAccess(
        this.prisma,
        actorId,
        serviceId,
        'service:members:view',
      );
      return invitations;
    }
    return this.prisma
      .$queryRaw`SELECT i."id", i."serviceId", s."name" AS "serviceName", u."username", sender."username" AS "inviterUsername", CASE WHEN EXISTS (SELECT 1 FROM "ServiceMinecraftConfiguration" mc WHERE mc."serviceId" = s."id") OR egg."key" ~* '(^|[.:_-])minecraft([.:_-]|$)' THEN 'minecraft' ELSE category."key" END AS "serviceCategoryKey", i."permissions", i."expiresAt", i."createdAt" FROM "ServiceInvitation" i JOIN "Service" s ON s."id" = i."serviceId" JOIN "User" u ON u."id" = i."userId" JOIN "User" sender ON sender."id" = i."inviterId" JOIN "ServiceCategory" category ON category."id" = s."categoryId" LEFT JOIN "Egg" egg ON egg."id" = s."eggId" WHERE i."userId" = ${actorId} AND i."acceptedAt" IS NULL AND i."expiresAt" > now() ORDER BY i."createdAt" DESC`;
  }
  async accept(actorId: number, id: string) {
    await this.schema();
    const committed = await this.prisma.$transaction(async (tx) => {
      const [reference] = await tx.$queryRaw<
        Invitation[]
      >`SELECT * FROM "ServiceInvitation" WHERE "id" = ${id} AND "userId" = ${actorId}`;
      if (!reference)
        throw new NotFoundException('SERVICE_INVITATION_NOT_FOUND');
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${reference.serviceId} FOR UPDATE`;
      const [invite] = await tx.$queryRaw<
        Invitation[]
      >`SELECT * FROM "ServiceInvitation" WHERE "id" = ${id} AND "userId" = ${actorId} FOR UPDATE`;
      if (!invite || invite.acceptedAt || invite.expiresAt <= new Date())
        throw new ConflictException('SERVICE_INVITATION_EXPIRED');
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${invite.inviterId} FOR SHARE`;
      if (
        !(await tx.user.findFirst({
          where: { id: invite.inviterId, isActive: true },
          select: { id: true },
        }))
      )
        throw new ConflictException('SERVICE_INVITATION_EXPIRED');
      const access = await resolveServiceAccess(
        tx,
        invite.inviterId,
        invite.serviceId,
        'service:members:manage',
      );
      if (access.ownerId !== invite.ownerId || access.ownerId === actorId)
        throw new ConflictException('SERVICE_INVITATION_EXPIRED');
      assertDelegatable(access, invite.permissions);
      if (
        await tx.serviceMember.findUnique({
          where: {
            serviceId_userId: { serviceId: invite.serviceId, userId: actorId },
          },
        })
      )
        throw new ConflictException('SERVICE_MEMBER_EXISTS');
      await tx.serviceMember.create({
        data: {
          serviceId: invite.serviceId,
          userId: actorId,
          permissions: invite.permissions,
        },
      });
      await tx.$executeRaw`UPDATE "ServiceInvitation" SET "acceptedAt" = now() WHERE "id" = ${id}`;
      await this.audit(
        tx,
        actorId,
        invite.serviceId,
        'SERVICE_INVITATION_ACCEPTED',
        actorId,
      );
      return { accepted: true, serviceId: invite.serviceId };
    });
    // Notify only after commit; refresh both service visibility and aggregate counts.
    invalidateNotifications({ userId: actorId, authorization: true });
    return committed;
  }
  async decline(actorId: number, id: string) {
    await this.schema();
    return this.prisma.$transaction(async (tx) => {
      // Lock in the same order as acceptance and revocation to serialize decisions.
      const [reference] = await tx.$queryRaw<
        Invitation[]
      >`SELECT * FROM "ServiceInvitation" WHERE "id" = ${id} AND "userId" = ${actorId}`;
      if (!reference)
        throw new NotFoundException('SERVICE_INVITATION_NOT_FOUND');
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${reference.serviceId} FOR UPDATE`;
      const [invite] = await tx.$queryRaw<
        Invitation[]
      >`SELECT * FROM "ServiceInvitation" WHERE "id" = ${id} AND "userId" = ${actorId} FOR UPDATE`;
      if (!invite || invite.acceptedAt || invite.expiresAt <= new Date())
        throw new ConflictException('SERVICE_INVITATION_EXPIRED');
      await tx.$executeRaw`DELETE FROM "ServiceInvitation" WHERE "id" = ${id} AND "userId" = ${actorId} AND "acceptedAt" IS NULL`;
      await this.audit(
        tx,
        actorId,
        invite.serviceId,
        'SERVICE_INVITATION_DECLINED',
        actorId,
      );
      return { declined: true };
    });
  }
  async revoke(actorId: number, serviceId: string, id: string) {
    await this.schema();
    return this.prisma.$transaction(async (tx) => {
      const access = await this.lock(tx, actorId, serviceId);
      const [invite] = await tx.$queryRaw<
        Invitation[]
      >`SELECT * FROM "ServiceInvitation" WHERE "id" = ${id} AND "serviceId" = ${serviceId} FOR UPDATE`;
      if (!invite) throw new NotFoundException('SERVICE_INVITATION_NOT_FOUND');
      assertDelegatable(access, ['service:view'], invite.permissions);
      await tx.$executeRaw`DELETE FROM "ServiceInvitation" WHERE "id" = ${id}`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_INVITATION_REVOKED',
        invite.userId,
      );
      return { removed: true };
    });
  }
}
