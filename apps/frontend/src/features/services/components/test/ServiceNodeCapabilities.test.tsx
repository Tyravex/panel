// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ServiceNodeCapabilities } from '../ServiceNodeCapabilities';
const mocks = vi.hoisted(() => ({ capabilities: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('@/features/nodes/api/nodesApi', () => ({ nodesApi: { capabilities: mocks.capabilities } }));
afterEach(cleanup);
describe('Selected node capabilities', () => {
  it('reports the actual connected executor capabilities', async () => {
    mocks.capabilities.mockResolvedValue({ connected: true, capabilities: ['service.install.v2', 'service.environment.secure.v1', 'service.disk-monitor.v1', 'service.environment-only.v1'] });
    render(<ServiceNodeCapabilities nodeId="node-1" />); await screen.findByText('adminServices.nodeCapabilities.online');
    expect(screen.getAllByText(/adminServices.nodeCapabilities.available/)).toHaveLength(4);
  });
  it('makes an offline node visible before the service is saved', async () => {
    mocks.capabilities.mockResolvedValue({ connected: false, capabilities: [] });
    render(<ServiceNodeCapabilities nodeId="offline-node" />); await screen.findByText('adminServices.nodeCapabilities.offline');
    expect(screen.getAllByText(/adminServices.nodeCapabilities.missing/)).toHaveLength(4);
  });
});
