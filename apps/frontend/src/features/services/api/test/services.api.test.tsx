// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { getActiveServiceInstallJob } from '../services.api';
import { useServiceInstallation } from '../../installation/hooks/useServiceInstallation';

const mocks = vi.hoisted(() => ({ get: vi.fn(), mutate: vi.fn() }));
vi.mock('@/shared/api/client', () => ({ api: { get: mocks.get } }));
vi.mock('@/shared/store/user', () => ({
  useUser: (select: (state: { user: { id: number } }) => unknown) => select({ user: { id: 7 } }),
}));
vi.mock('../../hooks/useCreateServiceInstallJob', () => ({
  useCreateServiceInstallJob: () => ({ isPending: false, isSuccess: false, mutate: mocks.mutate }),
}));
vi.mock('../../installation/hooks/useOwnerInstallationReadiness', () => ({
  useOwnerInstallationReadiness: () => ({ data: { ready: true }, isError: false }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it.each(['', null, undefined])('normalizes an empty active-job response (%s) to null', async (data) => {
  mocks.get.mockResolvedValue({ data });
  await expect(getActiveServiceInstallJob('service-1')).resolves.toBeNull();
  expect(mocks.get).toHaveBeenCalledWith('/services/service-1/jobs/active');
});

it('preserves an existing active job', async () => {
  const job = { id: 'job-1', type: 'INSTALL', status: 'RUNNING', progress: 10, createdAt: '' };
  mocks.get.mockResolvedValue({ data: job });
  await expect(getActiveServiceInstallJob('service-1')).resolves.toBe(job);
});

it('does not turn an API error into permission to install', async () => {
  const error = new Error('Job lookup failed');
  mocks.get.mockRejectedValue(error);
  await expect(getActiveServiceInstallJob('service-1')).rejects.toBe(error);
});

it('allows requesting installation after an empty HTTP response passes through the real job query', async () => {
  mocks.get.mockResolvedValue({ data: '' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(() => useServiceInstallation('service-1', 'DRAFT'), { wrapper });
  try {
    await waitFor(() => expect(hook.result.current.canRequestInstallation).toBe(true));
    expect(hook.result.current.job).toBeNull();
    hook.result.current.requestInstallation();
    expect(mocks.mutate).toHaveBeenCalledOnce();
  } finally {
    hook.unmount();
    client.clear();
  }
});
