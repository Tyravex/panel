// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OwnerInstallationReadiness } from '../OwnerInstallationReadiness';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/shared/session/model/auth.store', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { permissions: ['service:manage:any'] } }) }));
afterEach(cleanup);
it('links missing bot variables to the dedicated user configuration page', () => {
  const query = { data: { ready: false, blockers: ['REQUIRED_VARIABLES_MISSING'], missingVariables: ['TOKEN', 'MONGO_URI'] }, isPending: false, isError: false, isFetching: false, refetch: vi.fn() } as unknown as Parameters<typeof OwnerInstallationReadiness>[0]['query'];
  render(<MemoryRouter><OwnerInstallationReadiness serviceId="service-1" query={query} /></MemoryRouter>);
  expect(screen.getByText('TOKEN, MONGO_URI')).toBeTruthy();
  expect(screen.getByRole('link').getAttribute('href')).toBe('/services/service-1/configuration');
});
