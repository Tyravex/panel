import type { EggApprovalStatus } from '@shared/types';

export interface EggAvailabilityInput {
  approvalStatus?: EggApprovalStatus;
  isEnabled: boolean;
  repository?: { status?: 'ENABLED' | 'DISABLED'; archivedAt?: string | null };
}

export function eggAvailability(egg: EggAvailabilityInput) {
  if (egg.repository?.archivedAt || egg.repository?.status === 'DISABLED') return 'repositoryBlocked';
  if (!egg.isEnabled) return 'enableRequired';
  if (egg.repository?.status !== 'ENABLED') return 'verificationRequired';
  return 'assignable';
}
