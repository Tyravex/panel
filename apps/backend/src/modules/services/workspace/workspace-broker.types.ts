import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import type { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import type {
  DelegatedWorkspaceAccess,
  StoredDelegatedWorkspaceAccess,
} from '@/modules/plugins/sdk/backend-plugin';
import type { authorizeWorkspaceMember } from './workspace-authorization';

type AuthorizedWorkspaceRequest = Prisma.ServiceWorkspaceOperationGetPayload<{
  include: { service: { select: { nodeId: true; userId: true } } };
}> & { delegatedAccess: StoredDelegatedWorkspaceAccess | undefined };

/** Internal coordinator dependencies; these references never cross an HTTP or agent boundary. */
export interface WorkspaceBrokerContext {
  prisma: PrismaService;
  agent: AgentWebSocketLifecycle;
  plugins: PluginRuntimeService;
  waiting: Map<
    string,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (reason: unknown) => void;
      timer: NodeJS.Timeout;
    }
  >;
  runtimeCache: Map<
    string,
    { expires: number; promise: Promise<Record<string, unknown>> }
  >;
  invalidate: (serviceId: string) => void;
  authorize: (
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
  ) => Promise<AuthorizedWorkspaceRequest>;
  authorizeMember: typeof authorizeWorkspaceMember;
  projectRuntimeResult: (
    actorId: number,
    serviceId: string,
    operation: string,
    value: Record<string, unknown>,
    administrative: boolean,
    delegatedAccess?: DelegatedWorkspaceAccess,
    administrativeRequired?: readonly string[],
  ) => Promise<Record<string, unknown>>;
}
