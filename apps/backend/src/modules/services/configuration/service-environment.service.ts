import { WORKSPACE_READS } from '../workspace/workspace-contract';
import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import { isApplicationEnvironmentKey } from './service-environment.keys';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { validateEggManifest } from '@/modules/eggs/egg-manifest.validator';
import type { EggManifest } from '@shared/types';
import { resolveEggVariables } from '@/modules/eggs/catalog/egg-catalog-options';
import { decryptServiceEnvironment, encryptServiceEnvironment } from './service-environment.crypto';

@Injectable()
export class ServiceEnvironmentService {
  constructor(private readonly prisma: PrismaService) {}

  async metadata(serviceId: string) {
    const service = await this.prisma.service.findUnique({ where: { id: serviceId }, include: { egg: true, eggConfiguration: true } });
    if (!service) throw new NotFoundException('Service not found');
    const values = decryptServiceEnvironment(serviceId, service.eggConfiguration?.environmentEncrypted);
    const variables = service.egg ? resolveEggVariables(service.egg.manifest as unknown as EggManifest, service.eggConfiguration?.profileId) : [];
    const allowed = new Set(variables.map((entry) => entry.name));
    const configured = Object.keys(values).filter((name) => allowed.has(name) && values[name].length > 0);
    const required = variables.filter((entry) => entry.required).map((entry) => entry.name);
    return { configured, required, missing: required.filter((name) => !configured.includes(name)) };
  }

  async ownedMetadata(actorId: number, serviceId: string) {
    const service = await this.prisma.service.findFirst({ where: { id: serviceId, userId: actorId }, include: { egg: true, eggConfiguration: true } });
    if (!service) throw new NotFoundException('Service not found');
    const variables = (service.egg ? resolveEggVariables(service.egg.manifest as unknown as EggManifest, service.eggConfiguration?.profileId) : []).map(({ name, required, secret }) => ({ name, required, secret }));
    const values = decryptServiceEnvironment(serviceId, service.eggConfiguration?.environmentEncrypted);
    for (const name of Object.keys(values)) if (!variables.some(variable => variable.name === name) && isApplicationEnvironmentKey(name)) variables.push({ name, required: false, secret: true });
    const configured = variables.filter(({ name }) => !!values[name]).map(({ name }) => name);
    const required = variables.filter((variable) => variable.required).map(({ name }) => name);
    const active = await this.prisma.job.findFirst({ where: { serviceId, status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] } }, select: { id: true } });
    const scheduled=await this.prisma.serviceScheduleRun?.count({where:{serviceId,status:'RUNNING'}});
    return { ...(service.installStatus==='INSTALLED'?{sourceFileReadable:true}:{}), variables, configured, required, missing: required.filter((name) => !configured.includes(name)), editable: !!service.egg && ['DRAFT', 'FAILED', 'INSTALLED'].includes(service.installStatus) && !active && !scheduled };
  }

  updateOwned(actorId: number, serviceId: string, changes: unknown) {
    return this.write(actorId, serviceId, changes, true);
  }

  async update(actorId: number, serviceId: string, changes: unknown) {
    return this.write(actorId, serviceId, changes, false);
  }

  private async write(actorId: number, serviceId: string, changes: unknown, ownerOnly: boolean) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes) || Object.keys(changes).length > 64) throw new BadRequestException('Expected declared environment values');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({ where: { id: serviceId }, include: { egg: true, eggConfiguration: true } });
      // Ownership is checked under the row lock, including concurrent ownership transfers.
      if (!service || (ownerOnly && service.userId !== actorId)) throw new NotFoundException('Service not found');
      await assertScheduleReservation(tx,serviceId);
      if (!['DRAFT', 'FAILED', 'INSTALLED'].includes(service.installStatus)) throw new ConflictException('Environment is locked during installation');
      if (await tx.job.findFirst({ where: { serviceId, status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] } }, select: { id: true } })) throw new ConflictException('Environment is locked by an active installation');
      if (await tx.serviceWorkspaceOperation?.count({ where: { serviceId, operation: { notIn: [...WORKSPACE_READS] }, status: { in: ['PREPARED', 'SENT', 'EXECUTING'] }, expiresAt: { gt: new Date() } } })) throw new ConflictException('A workspace operation is active');
      if (!service.egg) throw new BadRequestException('Select an Egg first');
      validateEggManifest(service.egg.manifest);
      const manifest = service.egg.manifest as unknown as EggManifest;
      const allowed = new Set(resolveEggVariables(manifest, service.eggConfiguration?.profileId).map((entry) => entry.name));
      const values = decryptServiceEnvironment(serviceId, service.eggConfiguration?.environmentEncrypted);
      for (const [name, value] of Object.entries(changes)) {
        if ((!allowed.has(name) && !isApplicationEnvironmentKey(name)) || !(value === null || typeof value === 'string') || (typeof value === 'string' && (Buffer.byteLength(value) > 8192 || /[\r\n\0]/.test(value)))) throw new BadRequestException('Invalid or undeclared environment value');
        if (value === null) delete values[name]; else values[name] = value;
      }
      if (Object.keys(values).length > 64) throw new BadRequestException('Too many environment variables');
      if (Buffer.byteLength(JSON.stringify(values)) > 65536) throw new BadRequestException('Environment exceeds the allowed size');
      const environmentEncrypted = encryptServiceEnvironment(serviceId, values);
      await tx.serviceEggConfiguration.upsert({ where: { serviceId }, create: { serviceId, environmentEncrypted }, update: { environmentEncrypted } });
      await tx.service.update({ where: { id: serviceId }, data: { updatedAt: new Date() } });
      await tx.adminAuditLog.create({ data: { actorId, action: 'SERVICE_ENVIRONMENT_UPDATED', targetType: 'SERVICE', targetId: serviceId, metadata: { keys: Object.keys(changes) } } });
      return { configured: Object.keys(values) };
    });
  }
}
