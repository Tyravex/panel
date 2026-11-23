// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ServiceResourceSidebar } from '../ServiceResourceSidebar';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(cleanup);

it('shows allocated limits without inventing zero utilization when readings are absent', () => {
  render(<ServiceResourceSidebar limits={{ memoryMb: 512, cpuPercent: 50, diskMb: 1024 }} compact={false} />);
  expect(screen.getByText(/512 MiB/)).toBeTruthy();
  expect(screen.getAllByText('services.workspace.resources.noData')).toHaveLength(3);
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('distinguishes a measured zero from unavailable data and scales CPU against allocation', () => {
  render(<ServiceResourceSidebar limits={{ memoryMb: 512, cpuPercent: 50, diskMb: 1024 }} readings={{ memoryBytes: 0, cpuPercent: 25, diskBytes: 1048576 }} compact={false} />);
  expect(screen.getByText('0 MiB')).toBeTruthy();
  expect(screen.getByRole('progressbar', { name: 'services.workspace.resources.cpu' }).getAttribute('aria-valuenow')).toBe('50');
  expect(screen.queryByText('services.workspace.resources.noData')).toBeNull();
});
