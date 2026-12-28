// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AdminEgg } from "@shared/types";
import { EggActivationCard } from '../EggActivationCard';
const mocks = vi.hoisted(() => ({ permissions: [] as string[], approve: vi.fn(), enable: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('@/shared/session/model/auth.store', () => ({ useAuthStore: (selector: (state: unknown) => unknown) => selector({ user: { permissions: mocks.permissions } }) }));
vi.mock('../../api/eggsApi', () => ({ eggsApi: { approve: mocks.approve, enable: mocks.enable } }));
const egg = { id: 'egg-1', name: 'Node', version: '1.2.0', approvalStatus: 'PENDING', isEnabled: false, repository: { id: 'repo-1', name: 'Official', status: 'ENABLED', archivedAt: null } } as AdminEgg;
const show = (value = egg, onChanged = vi.fn()) => render(<MemoryRouter><EggActivationCard egg={value} onChanged={onChanged} /></MemoryRouter>);
beforeEach(() => { vi.clearAllMocks(); mocks.permissions = ['egg:approve', 'egg:manage', 'service:read:any']; mocks.approve.mockResolvedValue(undefined); mocks.enable.mockResolvedValue(undefined); }); afterEach(cleanup);
it('enables a legacy pending Egg using only the availability action', async () => {
    const refresh = vi.fn(); show(egg, refresh);
    fireEvent.click(screen.getByRole('button', { name: 'eggs.activation.enableAction' }));
    expect(mocks.enable).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'common.confirm' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(mocks.enable).toHaveBeenCalledWith('egg-1', true);
    expect(mocks.approve).not.toHaveBeenCalled();
  });
it('separately enables an approved Egg after confirmation', async () => {
  show({ ...egg, approvalStatus: 'APPROVED' });
  fireEvent.click(screen.getByRole('button', { name: 'eggs.activation.enableAction' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'common.confirm' }));
  await waitFor(() => expect(mocks.enable).toHaveBeenCalledWith('egg-1', true));
});
it('does not advertise assignment from a disabled repository', () => {
  show({ ...egg, approvalStatus: 'APPROVED', isEnabled: true, repository: { ...egg.repository!, status: 'DISABLED' } });
  expect(screen.getByText('eggs.activation.repositoryBlocked')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'eggs.activation.openServices' })).toBeNull();
});
it('shows the service path when ready and respects separate action permissions', () => {
  mocks.permissions = ['service:read:any']; show({ ...egg, approvalStatus: 'APPROVED', isEnabled: true });
  expect(screen.getByRole('link', { name: 'eggs.activation.openServices' }).getAttribute('href')).toBe('/admin/services');
  expect(screen.queryByRole('button', { name: 'eggs.disable' })).toBeNull(); expect(screen.queryByRole('button', { name: 'eggs.reject' })).toBeNull();
});
