import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { record } from '@/modules/eggs/catalog/egg-catalog-options';
import {
  filesDescriptor,
  readFilesManifest,
  emptyFilesManifest,
} from './project-files.manifest';
import { ProjectFilesStore } from './project-files.store';

@Injectable()
export class AgentProjectFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
    private readonly store: ProjectFilesStore,
  ) {}
  async deliver(
    nodeId: string,
    token: string,
    commandId: string,
    sessionId: string,
  ) {
    if (
      !(await this.nodes.authenticateNode(nodeId, token)) ||
      !this.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Project delivery unavailable');
    return this.prisma.$transaction(
      async (tx) => {
        const command = await tx.agentCommand.findUnique({
          where: { id: commandId },
          include: { job: true },
        });
        if (
          !command ||
          command.nodeId !== nodeId ||
          command.sessionId !== sessionId ||
          !(
            ['INSTALL', 'START', 'RESTART'].includes(command.job.type) &&
            command.operation ===
              (
                {
                  INSTALL: 'service.install',
                  START: 'service.start',
                  RESTART: 'service.restart',
                } as Record<string, string>
              )[command.job.type]
          ) ||
          !['SENT', 'ACCEPTED'].includes(command.status) ||
          !['QUEUED', 'RUNNING'].includes(command.job.status) ||
          command.job.serviceId !== command.serviceId
        )
          throw new ForbiddenException('Invalid project delivery binding');
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${command.serviceId} FOR UPDATE`;
        const service = await tx.service.findUnique({
          where: { id: command.serviceId },
          include: { eggConfiguration: true },
        });
        const snapshot = command.job.installConfig;
        if (
          !service ||
          service.nodeId !== nodeId ||
          service.eggConfiguration?.sourceType !== 'FILES' ||
          !record(snapshot) ||
          snapshot.formatVersion !== 2 ||
          snapshot.nodeId !== nodeId ||
          !record(snapshot.project) ||
          snapshot.project.kind !== 'files' ||
          !record(snapshot.egg) ||
          snapshot.egg.id !== service.eggId
        )
          throw new ForbiddenException('Project binding changed');
        const manifest =
          readFilesManifest(service.eggConfiguration.filesManifest) ??
          emptyFilesManifest();
        if (
          !manifest ||
          service.eggConfiguration.updatedAt > command.job.createdAt
        )
          throw new ForbiddenException(
            'Project changed after installation snapshot',
          );
        const descriptor = filesDescriptor(manifest);
        for (const key of [
          'bundleId',
          'sha256',
          'fileCount',
          'totalBytes',
        ] as const)
          if (snapshot.project[key] !== descriptor[key])
            throw new ForbiddenException('Project snapshot mismatch');
        const files = [];
        for (const file of manifest.files)
          files.push({
            ...file,
            contentBase64: (await this.store.read(service.id, file)).toString(
              'base64',
            ),
          });
        if (!this.agent.isCurrentNodeSession(nodeId, sessionId))
          throw new ForbiddenException('Project session expired');
        return {
          bundleId: descriptor.bundleId,
          sha256: descriptor.sha256,
          files,
        };
      },
      { timeout: 30000 },
    );
  }
}
