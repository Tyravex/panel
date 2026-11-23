import { expect, it } from 'vitest';
import { eggAvailability } from '../eggAvailability';
it('requires enabling and an active known repository before advertising assignment', () => {
  const egg = { approvalStatus: 'APPROVED' as const, isEnabled: true, repository: { status: 'ENABLED' as const, archivedAt: null } };
  expect(eggAvailability(egg)).toBe('assignable');
  expect(eggAvailability({ ...egg, repository: undefined })).toBe('verificationRequired');
  expect(eggAvailability({ ...egg, isEnabled: false })).toBe('enableRequired');
  expect(eggAvailability({ ...egg, approvalStatus: 'PENDING' })).toBe('assignable');
  expect(eggAvailability({ ...egg, repository: { status: 'DISABLED' } })).toBe('repositoryBlocked');
});
