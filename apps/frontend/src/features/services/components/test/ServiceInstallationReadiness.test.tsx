// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { ServiceInstallationReadiness } from '../ServiceInstallationReadiness';

const mocks = vi.hoisted(() => ({ compatibility: vi.fn(), updates: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('../../api/adminServicesApi', () => ({ adminServicesApi: { compatibility: mocks.compatibility, updates: mocks.updates } }));
afterEach(cleanup); beforeEach(() => { vi.clearAllMocks(); mocks.updates.mockResolvedValue([]); });
describe('Service installation readiness', () => {
  it('keeps an optional update failure separate from actual installation readiness', async () => {
    mocks.compatibility.mockResolvedValue({ ready: true, blockers: [], missingVariables: [] }); mocks.updates.mockRejectedValue(new Error('update unavailable'));
    const ready = vi.fn(); render(<ServiceInstallationReadiness serviceId="service-1" onReady={ready} />);
    await screen.findByText('adminServices.readyToInstall'); await waitFor(() => expect(ready).toHaveBeenLastCalledWith(true));
    expect(screen.getByText(/adminServices.updateCheckFailed/)).toBeTruthy();
  });
  it('shows real blockers and keeps installation disabled when required values are missing', async () => {
    mocks.compatibility.mockResolvedValue({ ready: false, blockers: ['REQUIRED_VARIABLES_MISSING'], missingVariables: ['TOKEN'] });
    const ready = vi.fn(); render(<ServiceInstallationReadiness serviceId="service-1" onReady={ready} />);
    await screen.findByText('TOKEN'); expect(ready).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText('adminServices.readyToInstall')).toBeNull();
  });
});
