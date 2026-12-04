import { object } from '../software-errors';

type RecoveryOperation = {
  id: string;
  action: string;
  status: string;
  phase: string;
  plan: unknown;
};

/** Follow only confirmed failed restores of this recovery target. */
export function softwareRecoveryChain(
  operations: RecoveryOperation[],
  restoreOperationId: string,
): string[] {
  const recovered = new Set([restoreOperationId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const operation of operations) {
      if (
        !recovered.has(operation.id) &&
        operation.action === 'RESTORE' &&
        operation.status === 'FAILED' &&
        operation.phase === 'RECOVERY_REQUIRED' &&
        object(operation.plan) &&
        typeof operation.plan.restoreOperationId === 'string' &&
        recovered.has(operation.plan.restoreOperationId)
      ) {
        recovered.add(operation.id);
        changed = true;
      }
    }
  }
  return [...recovered];
}
