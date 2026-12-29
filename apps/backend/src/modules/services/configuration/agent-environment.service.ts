import {
  ForbiddenException,
  HttpException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { HytaleAuthorizationService } from '../games/hytale/hytale-authorization.service';
import { HYTALE_AUTH_VARIABLES } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { decryptServiceEnvironment } from './service-environment.crypto';
import { sealAgentEnvironment } from './agent-environment-envelope';
import { record } from '@/modules/eggs/catalog/egg-catalog-options';

@Injectable()
export class AgentEnvironmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
    @Optional() private readonly hytale?: HytaleAuthorizationService,
  ) {}

  async deliver(
    nodeId: string,
    token: string,
    commandId: string,
    sessionId: string,
  ) {
    if (
      !token ||
      !commandId ||
      !sessionId ||
      !(await this.nodes.authenticateNode(nodeId, token)) ||
      !this.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Environment delivery is unavailable');
    let credentialError: HttpException | undefined;
    const envelope = await this.prisma.$transaction(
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
          throw new ForbiddenException('Environment delivery is unavailable');
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${command.serviceId} FOR UPDATE`;
        const service = await tx.service.findUnique({
          where: { id: command.serviceId },
          include: { eggConfiguration: true },
        });
        const snapshot = command.job.installConfig;
        if (
          !service ||
          service.nodeId !== nodeId ||
          !record(snapshot) ||
          snapshot.nodeId !== nodeId ||
          !record(snapshot.egg) ||
          snapshot.egg.id !== service.eggId ||
          !Array.isArray(snapshot.variables) ||
          snapshot.variables.length > 64
        )
          throw new ForbiddenException('Environment delivery is unavailable');
        if (
          service.eggConfiguration &&
          service.eggConfiguration.updatedAt > command.job.createdAt
        )
          throw new ForbiddenException(
            'Environment changed after the installation snapshot',
          );
        const values = decryptServiceEnvironment(
          service.id,
          service.eggConfiguration?.environmentEncrypted,
        );
        const selected: Record<string, string> = {};
        for (const variable of snapshot.variables) {
          if (!record(variable))
            throw new ForbiddenException('Invalid environment declarations');
          const name =
            snapshot.formatVersion === 2 ? variable.key : variable.name;
          if (
            typeof name !== 'string' ||
            !/^[A-Z][A-Z0-9_]{0,63}$/.test(name) ||
            typeof variable.required !== 'boolean'
          )
            throw new ForbiddenException('Invalid environment declarations');
          if (
            snapshot.egg.key === 'tyravex.hytale.vanilla' &&
            (HYTALE_AUTH_VARIABLES as readonly string[]).includes(name)
          )
            continue;
          if (variable.required && !values[name])
            throw new ForbiddenException(
              'Required environment values are missing',
            );
          if (values[name] !== undefined) selected[name] = values[name];
        }
        try {
          if (snapshot.egg.key === 'tyravex.hytale.vanilla') {
            if (!this.hytale)
              throw new ForbiddenException('HYTALE_AUTHORIZATION_REQUIRED');
            Object.assign(
              selected,
              await this.hytale.environment(
                tx,
                service.id,
                service.userId,
                command.job.type === 'INSTALL',
              ),
            );
          }
          // Recheck session ownership immediately before sealing; no values enter job or command records.
          if (!this.agent.isCurrentNodeSession(nodeId, sessionId))
            throw new ForbiddenException('Environment delivery is unavailable');
          return sealAgentEnvironment(
            token,
            {
              nodeId,
              serviceId: service.id,
              jobId: command.jobId,
              commandId,
              sessionId,
              expiresAt: new Date(Date.now() + 30000).toISOString(),
            },
            selected,
          );
        } catch (error) {
          if (
            snapshot.egg.key !== 'tyravex.hytale.vanilla' ||
            !(error instanceof HttpException)
          )
            throw error;
          // A provider can rotate a refresh token before session creation fails. Commit the new encrypted grant,
          // then report the safe error outside the transaction; rolling it back would strand the old token.
          credentialError = error;
          return null;
        }
      },
      { timeout: 30000 },
    );
    if (credentialError) throw credentialError;
    return envelope!;
  }
}
