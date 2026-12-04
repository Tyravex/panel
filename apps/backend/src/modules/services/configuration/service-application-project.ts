import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { EggManifest } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ServiceGitProjectService } from './service-git-project.service';
import { resolveEggSelection } from '@/modules/eggs/catalog/egg-catalog-options';
import { resolveServiceAccess } from '../access/service-access.service';

export async function resolveApplicationProject(
  prisma: PrismaService,
  projects: ServiceGitProjectService | undefined,
  input: { eggId?: string | null; profileId?: string },
  id?: string,
  ownerId?: number,
) {
  if (id && ownerId !== undefined)
    await resolveServiceAccess(prisma, ownerId, id, 'service:software:manage');
  const service = id
    ? await prisma.service.findFirst({
        where: { id },
        include: { eggConfiguration: true },
      })
    : null;
  if (id && !service) throw new NotFoundException('Service not found');
  const eggId = input.eggId ?? service?.eggId;
  const egg = eggId
    ? await prisma.egg.findUnique({ where: { id: eggId } })
    : null;
  if (!egg || !projects)
    throw new BadRequestException('APPLICATION_PROFILE_REQUIRED');
  const manifest = egg.manifest as unknown as EggManifest;
  const selection = resolveEggSelection(manifest, {
    profileId:
      input.profileId ??
      (service?.eggId === eggId
        ? (service?.eggConfiguration?.profileId ?? undefined)
        : undefined),
  });
  const application = manifest.catalog?.profiles.find(
    (profile) => profile.id === selection.profileId,
  )?.application;
  if (!application)
    throw new BadRequestException('APPLICATION_PROFILE_REQUIRED');
  return {
    eggId,
    profileId: selection.profileId,
    project: await projects.resolve(
      application.repositoryUrl,
      application.reference,
      application.subdirectory,
    ),
  };
}
