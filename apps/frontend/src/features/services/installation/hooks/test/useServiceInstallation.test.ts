// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useServiceInstallation } from '../useServiceInstallation';
vi.mock('@/features/services/hooks/useActiveServiceInstallJob', () => ({ useActiveServiceInstallJob: () => ({ data: null, isPending: false, isFetching: false, isError: false }) }));
vi.mock('@/features/services/hooks/useCreateServiceInstallJob', () => ({ useCreateServiceInstallJob: () => ({ isPending: false, isSuccess: false, mutate: vi.fn(), reset: vi.fn() }) }));
vi.mock('../useOwnerInstallationReadiness', () => ({ useOwnerInstallationReadiness: () => ({ data: { ready: true }, isError: false, refetch: vi.fn() }) }));
it('allows a ready draft and blocks installation after the service is installed', () => {
  const { result } = renderHook(() => useServiceInstallation('service-1', 'DRAFT'));
  expect(result.current.canRequestInstallation).toBe(true);
  const installed = renderHook(() => useServiceInstallation('service-1', 'INSTALLED'));
  expect(installed.result.current.canRequestInstallation).toBe(false);
});
