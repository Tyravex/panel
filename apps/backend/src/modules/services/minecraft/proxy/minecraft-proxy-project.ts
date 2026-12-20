import { BadRequestException } from '@nestjs/common';
import { isIP } from 'node:net';
import type { Prisma } from '@prisma/client';
import {
  isMinecraftProxyArtifact,
  isMinecraftProxySettings,
  type ServiceMinecraftProxyProject,
  type SaveMinecraftProxyConfiguration,
  type EggManifest,
} from '@shared/types';
import { serviceAddressHost } from '@/modules/node-network/addresses/service-address';

/** Durable recipes contain service references; current endpoints and tenant ownership are checked at dispatch. */
export async function minecraftProxyProject(
  tx: Prisma.TransactionClient,
  id: string,
  nodeId: string | null,
): Promise<ServiceMinecraftProxyProject> {
  const service = await tx.service.findUnique({
    where: { id },
    include: { egg: true, softwareConfiguration: true, portAllocation: true },
  });
  const definition = (
    service?.softwareConfiguration?.runtime as unknown as {
      proxyDefinition?: {
        input: SaveMinecraftProxyConfiguration;
        artifact: unknown;
      };
    }
  )?.proxyDefinition;
  const engine = (service?.egg?.manifest as unknown as EggManifest)?.catalog
    ?.proxy?.engine;
  if (
    !service ||
    !definition ||
    !engine ||
    !isMinecraftProxyArtifact(definition.artifact) ||
    definition.artifact.engine !== engine ||
    !service.portAllocation ||
    service.portAllocation.nodeId !== nodeId ||
    service.portAllocation.protocol !== 'tcp' ||
    !definition.input ||
    !Array.isArray(definition.input.backends) ||
    !isMinecraftProxySettings({
      engine,
      motd: definition.input.motd,
      maxPlayers: definition.input.maxPlayers,
      backends: definition.input.backends.map((row) => ({
        ...row,
        host: 'validation.example',
        port: 25565,
      })),
      fallback: definition.input.fallback,
    })
  )
    throw new BadRequestException('PROXY_CONFIGURATION_REQUIRED');
  const backends = [];
  for (const reference of definition.input.backends) {
    const target = await tx.service.findUnique({
      where: { id: reference.serviceId },
      include: {
        egg: true,
        node: { include: { domainEndpoint: true } },
        portAllocation: { include: { address: true } },
      },
    });
    // Sharing a read-only service does not confer permission to attach its player traffic.
    if (
      !target ||
      target.userId !== service.userId ||
      target.id === id ||
      (target.egg?.manifest as unknown as EggManifest)?.catalog?.install
        .mode !== 'minecraft' ||
      target.installStatus !== 'INSTALLED' ||
      target.portAllocation?.nodeId !== target.nodeId ||
      !target.portAllocation
    )
      throw new BadRequestException('PROXY_BACKEND_UNAVAILABLE');
    const host = serviceAddressHost(target);
    if (
      !host ||
      host === 'localhost' ||
      host === '::1' ||
      /^127\./.test(host) ||
      host === '0.0.0.0' ||
      (isIP(host) === 0 && !/^[A-Za-z0-9][A-Za-z0-9.\-]{0,252}$/.test(host))
    )
      throw new BadRequestException('PROXY_BACKEND_ADDRESS_REQUIRED');
    backends.push({
      serviceId: target.id,
      name: reference.name,
      host,
      port: target.portAllocation.hostPort,
    });
  }
  const proxy = {
    engine,
    motd: definition.input.motd,
    maxPlayers: definition.input.maxPlayers,
    backends,
    fallback: definition.input.fallback,
  };
  if (!isMinecraftProxySettings(proxy))
    throw new BadRequestException('PROXY_CONFIGURATION_REQUIRED');
  return {
    kind: 'minecraft-proxy',
    subdirectory: '.',
    javaMajor: 25,
    hostPort: service.portAllocation.hostPort,
    ...(service.portAllocation.bindIp &&
    service.portAllocation.bindIp !== '0.0.0.0'
      ? { hostIp: service.portAllocation.bindIp }
      : {}),
    artifact: definition.artifact,
    proxy,
  };
}
