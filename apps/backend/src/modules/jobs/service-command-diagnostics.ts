import {
  operationalError,
  operationalId,
} from '@/infrastructure/observability/operational-error';

export interface ServiceCommandContext {
  stage:
    | 'load-outcomes'
    | 'project-outcome'
    | 'load-jobs'
    | 'check-node'
    | 'prepare-command'
    | 'send-command'
    | 'dispatch-recovery';
  jobId?: string;
  serviceId?: string | null;
  nodeId?: string;
  commandId?: string;
}

export function serviceCommandDiagnostic(
  event:
    | 'service_command_coordination_failed'
    | 'service_command_dispatch_failed',
  context: ServiceCommandContext,
  error: unknown,
) {
  return JSON.stringify({
    event,
    stage: context.stage,
    jobId: operationalId(context.jobId),
    serviceId: operationalId(context.serviceId),
    nodeId: operationalId(context.nodeId),
    commandId: operationalId(context.commandId),
    ...operationalError(error),
    sentCommandsRetried: false,
  });
}
