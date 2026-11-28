import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ServiceMinecraftProject } from '@shared/types';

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
  return {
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
