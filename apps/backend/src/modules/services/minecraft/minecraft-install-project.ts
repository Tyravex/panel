import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  isMinecraftSoftwareArtifact,
  type ServiceMinecraftProject,
  type MinecraftSoftwareArtifact,
  type ServiceInstallPayloadV2,
} from '@shared/types';

export async function minecraftInstallProject(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string | null,
): Promise<ServiceMinecraftProject> {
  const configuration = await tx.serviceMinecraftConfiguration.findUnique({
    where: { serviceId },
  });
  const port = await tx.servicePortAllocation.findUnique({
    where: { serviceId },
  });
  if (
    !configuration ||
    !configuration.eulaAcceptedAt ||
    !port ||
    port.nodeId !== nodeId ||
    port.protocol !== 'tcp'
  )
    throw new BadRequestException('MINECRAFT_CONFIGURATION_REQUIRED');
  const identity = await tx.serviceSoftwareConfiguration.findUnique({
    where: { serviceId },
  });
  const service = await tx.service.findUnique({
    where: { id: serviceId },
    include: { egg: true },
  });
  const engine =
    identity?.engine ??
    (service?.egg?.manifest as unknown as import('@shared/types').EggManifest)
      ?.catalog?.minecraft?.engine ??
    'vanilla';
  const runtime = identity?.runtime as {
    initialEggId?: string;
    initialArtifact?: MinecraftSoftwareArtifact;
    payload?: ServiceInstallPayloadV2;
    artifact?: MinecraftSoftwareArtifact;
  } | null;
  // Starts reuse the successfully installed recipe, including older Paper/Fabric plans.
  const installed =
    runtime?.payload?.project.kind === 'minecraft' &&
    runtime.payload.serviceId === serviceId &&
    runtime.payload.nodeId === nodeId;
  const custom = identity?.management === 'CUSTOM';
  let softwareArtifact =
    engine !== 'vanilla' ? runtime?.initialArtifact : undefined;
  if (
    (engine !== 'vanilla' || custom) &&
    installed &&
    runtime?.payload?.project.kind === 'minecraft'
  )
    softwareArtifact =
      runtime.artifact ?? runtime.payload.project.softwareArtifact;
  if (
    !custom &&
    engine !== 'vanilla' &&
    (!isMinecraftSoftwareArtifact(softwareArtifact) ||
      (!installed && runtime?.initialEggId !== service?.eggId) ||
      softwareArtifact.engine !== engine ||
      identity?.gameVersion !== configuration.version)
  )
    throw new BadRequestException('MINECRAFT_CONFIGURATION_REQUIRED');
  // Declaring a custom JAR is an identity change, not a request to reinstall it.
  // Preserve a known launcher when available, while allowing legacy custom JAR starts.
  if (
    softwareArtifact &&
    (!isMinecraftSoftwareArtifact(softwareArtifact) ||
      (softwareArtifact.gameVersion &&
        softwareArtifact.gameVersion !== configuration.version))
  )
    throw new BadRequestException('MINECRAFT_CONFIGURATION_REQUIRED');
  return {
    ...(softwareArtifact ? { softwareArtifact } : {}),
    kind: 'minecraft',
    subdirectory: '.',
    version: configuration.version,
    url: configuration.artifactUrl,
    sha1: configuration.artifactSha1,
    bytes: configuration.artifactBytes,
    javaMajor: configuration.javaMajor,
    hostPort: port.hostPort,
    ...(port.bindIp && port.bindIp !== '0.0.0.0'
      ? { hostIp: port.bindIp }
      : {}),
    eulaAccepted: true,
  };
}
