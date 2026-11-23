import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import type { EggManifest } from '@shared/types';
import { buildInstallCatalog } from '@/modules/eggs/catalog/egg-catalog-options';
import { ProjectFilesStore } from './project-files.store';
import { fileProjectBlockers, MAX_PROJECT_FILE_BYTES, readFilesManifest, validProjectPath } from './project-files.manifest';

@Injectable()
export class ServiceProjectFilesService {
  constructor(private readonly prisma: PrismaService, private readonly store: ProjectFilesStore) {}
  async get(actorId: number, id: string, administrative = false) {
    const service = await this.prisma.service.findFirst({ where: { id, ...(administrative ? {} : { userId: actorId }) }, include: { egg: true, eggConfiguration: true } });
    if (!service) throw new NotFoundException('Service not found');
    const manifest = readFilesManifest(service.eggConfiguration?.filesManifest);
    const active = await this.prisma.job.count({ where: { serviceId: id, status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] } } });
    return { updatedAt: service.updatedAt.toISOString(), sourceType: service.eggConfiguration?.sourceType ?? 'FILES', editable: ['DRAFT', 'INSTALLED'].includes(service.installStatus) && !active && (service.eggConfiguration?.sourceType ?? 'FILES') === 'FILES', files: manifest?.files ?? [], blockers: (service.eggConfiguration?.sourceType ?? 'FILES') === 'FILES' ? await this.blockers(service) : [] };
  }
  async blockers(service: { id: string; egg?: { manifest: unknown } | null; eggConfiguration?: { filesManifest?: unknown; profileId?: string | null; runtimeVersion?: string | null } | null }) {
    const manifest = readFilesManifest(service.eggConfiguration?.filesManifest);
    const catalog = service.egg ? buildInstallCatalog(service.egg.manifest as EggManifest, { profileId: service.eggConfiguration?.profileId ?? undefined, runtimeVersion: service.eggConfiguration?.runtimeVersion ?? undefined }) : null;
    const pkg = manifest?.files.find((file) => file.path === 'package.json');
    let json: string | undefined;
    try { json = pkg && pkg.size <= 65536 ? (await this.store.read(service.id, pkg)).toString('utf8') : pkg ? '' : undefined; } catch { return ['PROJECT_FILES_UNAVAILABLE']; }
    return fileProjectBlockers(manifest, catalog, json);
  }
  async change(actorId: number, id: string, path: string, revision: string, content: Buffer | null, administrative = false) {
    if (!validProjectPath(path) || !revision || (content && content.length > MAX_PROJECT_FILE_BYTES)) throw new BadRequestException('Invalid file path, revision or size');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${id} FOR UPDATE`;
      const service = await tx.service.findUnique({ where: { id }, include: { eggConfiguration: true } });
      if (!service || (!administrative && service.userId !== actorId)) throw new NotFoundException('Service not found');
      await assertScheduleReservation(tx,id);
      if (!['DRAFT', 'INSTALLED'].includes(service.installStatus) || (service.eggConfiguration?.sourceType ?? 'FILES') !== 'FILES') throw new ConflictException('Files can be edited only on a draft or installed service using the files source');
      if (service.updatedAt.toISOString() !== revision) throw new ConflictException('Service changed; reload before uploading files');
      if (await tx.job.count({ where: { serviceId: id, status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] } } })) throw new ConflictException('An operation is active');
      const previous = readFilesManifest(service.eggConfiguration?.filesManifest);
      await this.store.prune(id, new Set(previous?.files.map((entry) => entry.sha256) ?? []));
      const files = (previous?.files ?? []).filter((entry) => entry.path !== path);
      if (content) files.push({ path, size: content.length, sha256: await this.store.put(id, content) });
      const manifest = readFilesManifest({ revision: randomUUID(), files })!;
      const filesManifest = manifest as unknown as Prisma.InputJsonValue;
      await tx.serviceEggConfiguration.upsert({ where: { serviceId: id }, create: { serviceId: id, sourceType: 'FILES', filesManifest }, update: { filesManifest } });
      await tx.service.update({ where: { id }, data: { updatedAt: new Date() } });
      await tx.adminAuditLog.create({ data: { actorId, action: content ? 'SERVICE_PROJECT_FILE_UPLOADED' : 'SERVICE_PROJECT_FILE_REMOVED', targetType: 'SERVICE', targetId: id, metadata: { path, size: content?.length ?? 0 } } });
    });
    return this.get(actorId, id, administrative);
  }
}
