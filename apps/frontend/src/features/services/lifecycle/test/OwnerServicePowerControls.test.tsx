// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OwnerServicePowerControls } from '../OwnerServicePowerControls';
const mocks = vi.hoisted(() => ({ reconcile: vi.fn(), power: vi.fn(), readiness: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('../../api/services.api', () => ({ requestServicePower: mocks.power, reconcileServicePower: mocks.reconcile }));
vi.mock('../../installation/hooks/useOwnerInstallationReadiness', () => ({ useOwnerInstallationReadiness: mocks.readiness }));
afterEach(cleanup); beforeEach(() => { vi.clearAllMocks(); mocks.readiness.mockReturnValue({ data: { startReady: true, startBlockers: [] }, refetch: vi.fn() }); mocks.power.mockResolvedValue(undefined); });
it('queues an owner command and refreshes the active operation', async () => {
  const onQueued = vi.fn().mockResolvedValue(undefined);
  render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={null} blocked={false} onQueued={onQueued} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'adminServices.lifecycle.restart' }));
  await waitFor(() => expect(onQueued).toHaveBeenCalledOnce());
  expect(mocks.power).toHaveBeenCalledWith('service-1', 'RESTART');
});
it('blocks duplicate commands while another operation is active', () => {
  render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={{ id: 'job', type: 'STOP', status: 'RUNNING', progress: 0, createdAt: '' }} blocked={false} onQueued={vi.fn()} /></MemoryRouter>);
  expect(screen.getAllByRole('button', { name: /adminServices.lifecycle/ }).every((button) => button.hasAttribute('disabled'))).toBe(true);
  expect(mocks.power).not.toHaveBeenCalled();
});

it('keeps stop and configuration available while files required for start are missing', () => {
 mocks.readiness.mockReturnValue({ data: { startReady: false, startBlockers: ['PROJECT_FILES_REQUIRED'] }, refetch: vi.fn() });
 render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={null} blocked={false} onQueued={vi.fn()} /></MemoryRouter>);
 expect(screen.getByRole('button', { name: 'adminServices.lifecycle.start' }).hasAttribute('disabled')).toBe(true);
 expect(screen.getByRole('button', { name: 'adminServices.lifecycle.stop' }).hasAttribute('disabled')).toBe(false);
 expect(screen.getByRole('link', { name: 'services.configuration.action' }).getAttribute('href')).toBe('/services/service-1/configuration');
 expect(screen.getByText('adminServices.installationBlockers.PROJECT_FILES_REQUIRED')).toBeTruthy();
});

it('requires confirmation before requesting Kill and does not require startup files', async () => {
  mocks.readiness.mockReturnValue({ data: { startReady: false, startBlockers: ['PROJECT_FILES_REQUIRED'], canKill: true }, refetch: vi.fn() });
  const onQueued = vi.fn().mockResolvedValue(undefined);
  render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={null} blocked={false} onQueued={onQueued} inline /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'services.power.kill' }));
  expect(screen.getByRole('alertdialog')).toBeTruthy();
  expect(mocks.power).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'services.power.killConfirm' }));
  await waitFor(() => expect(mocks.power).toHaveBeenCalledWith('service-1', 'KILL'));
  await waitFor(() => expect(onQueued).toHaveBeenCalledOnce());
});

it('disables Kill for an Agent that has not advertised support', () => {
  render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={null} blocked={false} onQueued={vi.fn()} /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'services.power.kill' }).hasAttribute('disabled')).toBe(true);
});

it('checks an uncertain operation without issuing another power command', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  mocks.reconcile.mockResolvedValue(undefined);
  render(<MemoryRouter><OwnerServicePowerControls serviceId="service-1" activeJob={{ id: 'job', type: 'START', status: 'RUNNING', progress: 10, createdAt: '', outcomeUnknown: true, canReconcile: true }} blocked={false} onQueued={refresh} inline /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'services.power.reconcile' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(mocks.reconcile).toHaveBeenCalledWith('service-1');
  expect(mocks.power).not.toHaveBeenCalled();
});
