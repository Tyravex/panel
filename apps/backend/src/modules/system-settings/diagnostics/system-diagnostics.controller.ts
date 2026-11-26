import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { statfs, readFile } from 'node:fs/promises';
import { X509Certificate } from 'node:crypto';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PrismaService } from '@/prisma/prisma.service';
import { StatusService } from '@/modules/status/status.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { securityKey } from '@/infrastructure/security/secret-vault';
import { PanelBackupStore } from '../backups/panel-backup.store';
import { PanelMailService } from '../mail/panel-mail.service';

const profiles = {
  bots: [
    'service.install.v2',
    'service.environment.secure.v1',
    'service.disk-monitor.v1',
    'service.environment-only.v1',
  ],
  minecraft: [
    'service.install.v2',
    'service.minecraft.v1',
    'service.disk-monitor.v1',
  ],
  valheim: [
    'service.install.v2',
    'service.steamcmd.valheim.v1',
    'service.disk-monitor.v1',
  ],
};
@Controller('admin/system/diagnostics')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('system:read')
export class SystemDiagnosticsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly health: StatusService,
    private readonly agents: AgentWebSocketLifecycle,
    private readonly backups: PanelBackupStore,
    private readonly mail: PanelMailService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async read() {
    const [health, backups, mail, nodes, nodeCount, plugins, queue] =
      await Promise.all([
        this.health.getStatus(),
        this.backups.readiness(),
        this.mail.readiness(),
        this.prisma.node.findMany({
          select: { id: true, name: true, status: true },
          orderBy: { name: 'asc' },
          take: 100,
        }),
        this.prisma.node.count(),
        this.prisma.plugin.findMany({
          select: { id: true, version: true, status: true },
          take: 100,
          orderBy: { id: 'asc' },
        }),
        this.prisma.job.groupBy({ by: ['status'], _count: { _all: true } }),
      ]);
    let keyReady = false;
    try {
      securityKey();
      keyReady = true;
    } catch {
      /* Return readiness, never keys. */
    }
    let disk: { availableBytes: string; totalBytes: string } | null = null;
    try {
      const stats = await statfs(process.cwd(), { bigint: true });
      disk = {
        availableBytes: String(stats.bavail * stats.bsize),
        totalBytes: String(stats.blocks * stats.bsize),
      };
    } catch {
      /* Unsupported platforms report unavailable, not zero. */
    }
    let agentCertificateExpiresAt: string | null = null;
    if (process.env.AGENT_TLS_CERT_FILE)
      try {
        const pem = await readFile(process.env.AGENT_TLS_CERT_FILE);
        if (pem.length <= 524288)
          agentCertificateExpiresAt = new Date(
            new X509Certificate(pem).validTo,
          ).toISOString();
      } catch {
        /* Invalid certificate readiness is explicit. */
      }
    return {
      measuredAt: new Date().toISOString(),
      health,
      process: {
        nodeVersion: process.version,
        uptimeSeconds: process.uptime(),
        memoryBytes: process.memoryUsage().rss,
        production: process.env.NODE_ENV === 'production',
      },
      disk,
      prerequisites: {
        securityKeyReady: keyReady,
        agentCertificateExpiresAt,
        publicUrlConfigured: mail.publicUrlReady,
        loginProtectionReady: health.cache.status === 'ok',
      },
      backups,
      mail,
      nodes: {
        total: nodeCount,
        items: nodes.map((node) => {
          const connected = this.agents.isNodeConnected(node.id),
            capabilities = this.agents.getNodeCapabilities(node.id);
          return {
            ...node,
            connected,
            capabilities,
            compatibility: Object.fromEntries(
              Object.entries(profiles).map(([profile, required]) => [
                profile,
                {
                  supported:
                    connected &&
                    required.every((capability) =>
                      capabilities.includes(capability),
                    ),
                  missing: required.filter(
                    (capability) => !capabilities.includes(capability),
                  ),
                },
              ]),
            ),
          };
        }),
      },
      plugins,
      queue,
    };
  }
}
