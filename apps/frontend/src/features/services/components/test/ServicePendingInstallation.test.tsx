// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ServicePendingInstallation } from '../ServicePendingInstallation';

const mocks = vi.hoisted(() => ({ cancel: vi.fn(), translate: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.translate }) }));
vi.mock('../../api/adminServicesApi', () => ({ adminServicesApi: { cancelInstallation: mocks.cancel } }));
const job = { id: 'job-1', type: 'INSTALL', status: 'PENDING', progress: 0, createdAt: '', canCancel: true };
afterEach(cleanup); beforeEach(() => { vi.clearAllMocks(); mocks.cancel.mockResolvedValue(undefined); });
describe('Pending installation cancellation', () => {
  it('requires confirmation before requesting cancellation', async () => {
    const onCancelled = vi.fn(); render(<ServicePendingInstallation serviceId="service-1" job={job} canInstall disabled={false} onCancelled={onCancelled} />);
    fireEvent.click(screen.getByRole('button', { name: 'adminServices.pendingInstallation.cancel' }));
    expect(mocks.cancel).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'adminServices.pendingInstallation.cancel' }));
    await waitFor(() => expect(onCancelled).toHaveBeenCalledOnce());
    expect(mocks.cancel).toHaveBeenCalledWith('service-1', 'job-1');
  });
  it('keeps the job visible when dispatch claims it before cancellation', async () => {
    const onCancelled = vi.fn(); mocks.cancel.mockRejectedValue(new Error('INSTALL_CANCELLATION_UNSAFE'));
    render(<ServicePendingInstallation serviceId="service-1" job={job} canInstall disabled={false} onCancelled={onCancelled} />);
    fireEvent.click(screen.getByRole('button', { name: 'adminServices.pendingInstallation.cancel' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'adminServices.pendingInstallation.cancel' }));
    await screen.findByRole('alert'); expect(onCancelled).not.toHaveBeenCalled();
  });
  it.each([{ canInstall: false, canCancel: true }, { canInstall: true, canCancel: false }])('hides cancellation without both authorization and eligibility: %j', ({ canInstall, canCancel }) => {
    render(<ServicePendingInstallation serviceId="service-1" job={{ ...job, canCancel }} canInstall={canInstall} disabled={false} onCancelled={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'adminServices.pendingInstallation.cancel' })).toBeNull();
  });
});
