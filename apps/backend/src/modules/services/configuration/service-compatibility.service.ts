import { decryptServiceEnvironment } from './service-environment.crypto';
import { validateGameEnvironment } from '../games/game-environment';
import { selectAdvertisedImpostorIPv4 } from '../games/impostor-public-address';
import {
  nativeArchiveRecipe,
  steamGameRecipe,
  steamGameInstallationCapability,
} from '@shared/types';
import { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { installationEmailMissing } from './installation-email-policy';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceEnvironmentService } from './service-environment.service';
import { resolveEggNetwork, type EggManifest } from '@shared/types';
import { networkBlockers } from '@/modules/node-network/service-network.policy';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceProjectFilesService } from '../files/service-project-files.service';
import {
  readFilesManifest,
  fileProjectBlockers,
} from '../files/project-files.manifest';
import { buildInstallCatalog } from '@/modules/eggs/catalog/egg-catalog-options';

@Injectable()
export class ServiceCompatibilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly environment: ServiceEnvironmentService,
    private readonly agent: AgentWebSocketLifecycle,
    private readonly files?: ServiceProjectFilesService,
    private readonly workspace?: ServiceWorkspaceBroker,
    @Optional() private readonly configuration?: ConfigurationRepository,
  ) {}

  async get(serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: {
        egg: { include: { repository: true } },
        eggConfiguration: true,
        node: { include: { domainEndpoint: true } },
        portAllocation: { include: { address: true } },
        portReservations: true,
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    const blockers: string[] = [];
    if (
      this.configuration &&
      (await this.configuration.read('security')).value
        .requireVerifiedEmailForInstall &&
      (await installationEmailMissing(this.prisma, service))
    )
      blockers.push('EMAIL_VERIFICATION_REQUIRED');
    if (!service.egg) blockers.push('EGG_REQUIRED');
    if (!service.nodeId) blockers.push('NODE_REQUIRED');
    if (
      service.egg &&
      (!service.egg.isEnabled || service.egg.repository.status !== 'ENABLED')
    )
      blockers.push('EGG_UNAVAILABLE');
    const catalog = (
      service.egg?.manifest as unknown as EggManifest | undefined
    )?.catalog;
    const effectiveCatalog = service.egg
      ? buildInstallCatalog(service.egg.manifest as unknown as EggManifest, {
          profileId: service.eggConfiguration?.profileId ?? undefined,
          runtimeVersion: service.eggConfiguration?.runtimeVersion ?? undefined,
        })
      : null;
    const metadata = await this.environment.metadata(serviceId);
    if (metadata.missing.length) blockers.push('REQUIRED_VARIABLES_MISSING');
    const nodeConnected =
      !!service.nodeId && this.agent.isNodeConnected(service.nodeId);
    const capabilities = nodeConnected
      ? this.agent.getNodeCapabilities(service.nodeId!)
      : [];
    const requiredCapabilities = catalog
      ? [
          'service.install.v2',
          'service.environment.secure.v1',
          'service.disk-monitor.v1',
          'service.environment-only.v1',
        ]
      : ['service.install.v1', 'service.disk-quota.v1'];
    const minecraft = catalog?.install.mode === 'minecraft';
    const proxy = catalog?.install.mode === 'minecraft-proxy';
    if (proxy) {
      requiredCapabilities.push('service.minecraft.proxy.v1');
      const row = await this.prisma.serviceSoftwareConfiguration.findUnique({
        where: { serviceId },
      });
      if (!(row?.runtime as { proxyDefinition?: unknown })?.proxyDefinition)
        blockers.push('PROXY_CONFIGURATION_REQUIRED');
    }
    const nativeArchive = catalog?.install.mode === 'native-archive';
    const steam = catalog?.install.mode === 'steamcmd';
    const hytale = catalog?.install.mode === 'hytale';
    const requirements = resolveEggNetwork(
      service.egg?.manifest as unknown as EggManifest | undefined,
    );
    blockers.push(
      ...networkBlockers(
        requirements,
        service.portAllocation?.address?.alias ??
          service.portAllocation?.address?.host ??
          service.node?.connectionHost ??
          service.node?.domainEndpoint?.hostname,
        service.portAllocation ?? null,
        service.portReservations ?? [],
        service.nodeId,
      ),
    );
    if (
      service.portAllocation?.bindIp &&
      service.portAllocation.bindIp !== '0.0.0.0'
    ) {
      requiredCapabilities.push('service.network.addresses.v1');
      if (
        nodeConnected &&
        !capabilities.includes('service.network.addresses.v1')
      )
        blockers.push('AGENT_NETWORK_UNAVAILABLE');
    }
    if (
      !minecraft &&
      !proxy &&
      !steam &&
      !nativeArchive &&
      !hytale &&
      service.portAllocation
    ) {
      requiredCapabilities.push('service.network.v1');
      if (nodeConnected && !capabilities.includes('service.network.v1'))
        blockers.push('AGENT_NETWORK_UNAVAILABLE');
    }
    if (nativeArchive) {
      const recipe = nativeArchiveRecipe(service.egg?.key);
      if (!recipe) blockers.push('GAME_RECIPE_UNSUPPORTED');
      else {
        requiredCapabilities.push(`service.native-archive.${recipe.id}.v1`);
        if (recipe.id === 'impostor') {
          const address = service.portAllocation?.address;
          try {
            selectAdvertisedImpostorIPv4(
              address
                ? [address.ipv4, address.host]
                : [
                    service.node?.domainEndpoint?.ipv4,
                    service.node?.connectionHost,
                  ],
            );
          } catch {
            blockers.push('NETWORK_ADVERTISED_IPV4_REQUIRED');
          }
        }
        if (
          (service.memoryMb ?? 0) < recipe.memoryMb ||
          (service.diskMb ?? 0) < recipe.diskMb
        )
          blockers.push('INVALID_RESOURCE_LIMITS');
        try {
          validateGameEnvironment(
            'native-game',
            decryptServiceEnvironment(
              serviceId,
              service.eggConfiguration?.environmentEncrypted,
            ),
            service.egg?.key,
          );
        } catch {
          blockers.push('NATIVE_GAME_CONFIGURATION_INVALID');
        }
      }
    }
    if (steam) {
      const sevenDays = catalog?.startup.mode === '7-days-to-die';
      const recipe = steamGameRecipe(service.egg?.key);
      const capability = recipe
        ? steamGameInstallationCapability(recipe, effectiveCatalog?.profileId)
        : sevenDays
          ? 'service.steamcmd.sevendaystodie.v1'
          : 'service.steamcmd.valheim.v1';
      requiredCapabilities.push(capability);
      if (nodeConnected && !capabilities.includes(capability))
        blockers.push('AGENT_STEAM_UNAVAILABLE');
      if (
        (service.memoryMb ?? 0) <
          (recipe?.memoryMb ?? (sevenDays ? 8192 : 4096)) ||
        (service.diskMb ?? 0) < (recipe?.diskMb ?? (sevenDays ? 20480 : 10240))
      )
        blockers.push(
          recipe
            ? 'STEAM_GAME_RESOURCES_REQUIRED'
            : sevenDays
              ? 'SEVEN_DAYS_RESOURCES_REQUIRED'
              : 'VALHEIM_RESOURCES_REQUIRED',
        );
      try {
        validateGameEnvironment(
          catalog.startup.mode,
          decryptServiceEnvironment(
            serviceId,
            service.eggConfiguration?.environmentEncrypted,
          ),
          service.egg?.key,
        );
      } catch {
        blockers.push(
          recipe
            ? 'STEAM_GAME_CONFIGURATION_INVALID'
            : sevenDays
              ? 'SEVEN_DAYS_CONFIGURATION_INVALID'
              : 'VALHEIM_CONFIGURATION_INVALID',
        );
      }
    }
    if (hytale) {
      requiredCapabilities.push('service.hytale.v1');
      if ((service.memoryMb ?? 0) < 4096 || (service.diskMb ?? 0) < 16384)
        blockers.push('HYTALE_RESOURCES_REQUIRED');
      const authorized = await this.prisma.serviceGameAuthorization.findMany({
        where: {
          serviceId,
          ownerUserId: service.userId ?? -1,
          credentialsEncrypted: { not: null },
        },
        select: { purpose: true, credentialsEncrypted: true },
      });
      if (!authorized.some((row) => row.purpose === 'download'))
        blockers.push('HYTALE_DOWNLOAD_AUTH_REQUIRED');
      if (
        !authorized.some(
          (row) =>
            row.purpose === 'server' &&
            decryptServiceEnvironment(
              `hytale:server:${serviceId}`,
              row.credentialsEncrypted,
            ).profileId,
        )
      )
        blockers.push('HYTALE_SERVER_AUTH_REQUIRED');
      try {
        validateGameEnvironment(
          'hytale',
          decryptServiceEnvironment(
            serviceId,
            service.eggConfiguration?.environmentEncrypted,
          ),
        );
      } catch {
        blockers.push('HYTALE_PATCHLINE_INVALID');
      }
    }
    if (minecraft) {
      requiredCapabilities.push('service.minecraft.v1');
      if (catalog?.minecraft?.engine === 'quilt')
        requiredCapabilities.push('service.minecraft.quilt.v1');
      if (catalog?.minecraft?.engine === 'folia')
        requiredCapabilities.push('service.minecraft.folia.v1');
      if (catalog?.minecraft?.engine === 'arclight')
        requiredCapabilities.push('service.minecraft.arclight.v1');
      if (catalog?.minecraft?.engine === 'spongevanilla')
        requiredCapabilities.push('service.minecraft.spongevanilla.v1');
      if (catalog?.minecraft?.engine === 'canvas')
        requiredCapabilities.push('service.minecraft.canvas.v1');
      if (catalog?.minecraft?.engine && catalog.minecraft.engine !== 'vanilla')
        requiredCapabilities.push('service.minecraft.engines.v1');
      const configuration =
        await this.prisma.serviceMinecraftConfiguration.findUnique({
          where: { serviceId },
        });
      const allocation = await this.prisma.servicePortAllocation.findUnique({
        where: { serviceId },
      });
      if (
        !configuration?.eulaAcceptedAt ||
        !allocation ||
        allocation.nodeId !== service.nodeId ||
        configuration.javaMajor.toString() !==
          service.eggConfiguration?.runtimeVersion
      )
        blockers.push('MINECRAFT_CONFIGURATION_REQUIRED');
      if (
        (service.memoryMb ?? 0) <
          (['canvas', 'arclight'].includes(catalog?.minecraft?.engine ?? '')
            ? 4096
            : catalog?.minecraft?.engine === 'spongevanilla'
              ? 2048
              : 1024) ||
        (service.diskMb ?? 0) < 1024
      )
        blockers.push('INVALID_RESOURCE_LIMITS');
    }
    // An offline node has unknown capabilities, not proven missing installer support.
    if (
      nodeConnected &&
      service.egg &&
      !requiredCapabilities
        .filter((entry) => entry !== 'service.minecraft.v1')
        .every((entry) => capabilities.includes(entry))
    )
      blockers.push('AGENT_INSTALL_EXECUTION_UNAVAILABLE');
    if (
      minecraft &&
      nodeConnected &&
      !capabilities.includes('service.minecraft.v1')
    )
      blockers.push('AGENT_MINECRAFT_UNAVAILABLE');
    if (effectiveCatalog?.install.packageManager === 'pnpm') {
      requiredCapabilities.push('service.package-manager.pnpm.v1');
      if (
        nodeConnected &&
        !capabilities.includes('service.package-manager.pnpm.v1')
      )
        blockers.push('AGENT_PACKAGE_MANAGER_UNAVAILABLE');
    }
    if (process.env.SERVICE_AGENT_COMMANDS_ENABLED !== 'true' || !catalog)
      blockers.push('PANEL_INSTALL_DISPATCH_UNAVAILABLE');
    const sourceType =
      service.eggConfiguration?.sourceType ??
      (service.eggConfiguration?.projectRepositoryUrl ||
      service.eggConfiguration?.projectCommit
        ? 'GIT'
        : 'FILES');
    if (
      catalog &&
      !minecraft &&
      !proxy &&
      !steam &&
      !nativeArchive &&
      !hytale &&
      sourceType === 'FILES'
    ) {
      requiredCapabilities.push('service.project-files.v1');
      if (nodeConnected && !capabilities.includes('service.project-files.v1'))
        blockers.push('AGENT_FILE_SOURCE_UNAVAILABLE');
    } else if (
      catalog &&
      !minecraft &&
      !proxy &&
      !steam &&
      !nativeArchive &&
      !hytale &&
      !service.eggConfiguration?.projectCommit
    )
      blockers.push(
        sourceType === 'APPLICATION'
          ? 'APPLICATION_PROFILE_REQUIRED'
          : 'PUBLIC_GIT_PROJECT_REQUIRED',
      );
    if (service.nodeId && !nodeConnected) blockers.push('NODE_OFFLINE');
    if (!service.userId) blockers.push('OWNER_REQUIRED');
    if (
      !service.memoryMb ||
      service.memoryMb < 128 ||
      !service.cpuPercent ||
      service.cpuPercent > 100 ||
      !service.diskMb
    )
      blockers.push('INVALID_RESOURCE_LIMITS');
    const startBlockers = [...blockers];
    if (
      service.installStatus === 'INSTALLED' &&
      capabilities.includes('service.workspace.v1') &&
      this.workspace &&
      service.userId
    ) {
      try {
        const runtime = await this.workspace.preflight(
          service.userId,
          serviceId,
        );
        if (Array.isArray(runtime.startBlockers))
          startBlockers.push(
            ...runtime.startBlockers.filter(
              (value): value is string => typeof value === 'string',
            ),
          );
        else startBlockers.push('AGENT_WORKSPACE_UNAVAILABLE');
      } catch {
        startBlockers.push('AGENT_WORKSPACE_UNAVAILABLE');
      }
    } else if (
      sourceType === 'FILES' &&
      !minecraft &&
      !proxy &&
      !steam &&
      !nativeArchive &&
      !hytale
    )
      startBlockers.push(
        ...(this.files
          ? await this.files.blockers(service)
          : fileProjectBlockers(
              readFilesManifest(service.eggConfiguration?.filesManifest),
              effectiveCatalog,
            )),
      );
    return {
      canKill: nodeConnected && capabilities.includes('service.kill.v1'),
      startReady: startBlockers.length === 0,
      startBlockers,
      ready: blockers.length === 0,
      contractVersion: catalog ? 2 : 1,
      blockers,
      missingVariables: metadata.missing,
      requiredCapabilities,
      agentCapabilities: capabilities,
      nodeConnected,
      catalog: service.egg
        ? buildInstallCatalog(service.egg.manifest as unknown as EggManifest, {
            profileId: service.eggConfiguration?.profileId ?? undefined,
            runtimeVersion:
              service.eggConfiguration?.runtimeVersion ?? undefined,
          })
        : null,
    };
  }

  async updates(serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { egg: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    if (!service.egg) return [];
    if (!/^\d+\.\d+\.\d+$/.test(service.egg.version)) return [];
    const current = service.egg.version.split('.').map(BigInt);
    const candidates = await this.prisma.egg.findMany({
      where: {
        repositoryId: service.egg.repositoryId,
        key: service.egg.key,
        isEnabled: true,
        repository: { status: 'ENABLED' },
      },
      select: { id: true, name: true, version: true },
    });
    return candidates.filter((entry) => {
      if (!/^\d+\.\d+\.\d+$/.test(entry.version)) return false;
      const next = entry.version.split('.').map(BigInt);
      for (let index = 0; index < 3; index++) {
        if (next[index] > current[index]) return true;
        if (next[index] < current[index]) return false;
      }
      return false;
    });
  }
}
