// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AdminEgg } from '@shared/types';
import { useAdminEgg } from '../useAdminEgg';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../api/eggsApi', () => ({ eggsApi: { get: mocks.get } }));
it('retains the current Egg during a status refresh so the manifest editor is not unmounted', async () => {
  const egg = { id: 'egg-1', isEnabled: false } as AdminEgg;
  let complete!: (egg: AdminEgg) => void;
  mocks.get.mockResolvedValueOnce(egg).mockImplementationOnce(() => new Promise<AdminEgg>((resolve) => { complete = resolve; }));
  const { result } = renderHook(() => useAdminEgg('egg-1'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.loading).toBe(true));
  expect(result.current.egg).toBe(egg);
  await act(async () => complete({ ...egg, isEnabled: true }));
  await waitFor(() => expect(result.current.egg?.isEnabled).toBe(true));
});
