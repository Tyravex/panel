import type { ServiceAccessSummary } from '@shared/types';
import { serviceSummarySelect, toServiceSummary } from '../service-summary';

const row: Parameters<typeof toServiceSummary>[0] = {
  id: 'service',
  name: 'Minecraft',
  description: null,
  nodeId: 'node',
  node: {
    connectionHost: '192.0.2.1',
    domainEndpoint: null,
    location: { country: 'Germany' },
  },
  presentation: null,
  portAllocation: null,
  minecraftConfiguration: null,
  domains: [],
  userId: 7,
  categoryId: 'games',
  installStatus: 'DRAFT',
  memoryMb: 512,
  cpuPercent: 100,
  diskMb: 1024,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  category: { key: 'minecraft', name: 'Minecraft' },
  egg: null,
};
const access: ServiceAccessSummary = {
  serviceId: row.id,
  ownerId: row.userId,
  isOwner: false,
  permissions: ['service:view'],
};

describe('Minimal service card location projection', () => {
  it('selects only the country from the assigned node location', () => {
    expect(serviceSummarySelect.node.select.location).toEqual({
      select: { country: true },
    });
    expect(toServiceSummary(row).nodeCountry).toBe('Germany');
    expect(toServiceSummary(row)).not.toHaveProperty('node');
    expect(toServiceSummary(row)).not.toHaveProperty('nodeId');
  });
  it('requires network read permission for the node country in user projections', () => {
    expect(toServiceSummary(row, access).nodeCountry).toBeNull();
    expect(
      toServiceSummary(row, {
        ...access,
        permissions: ['service:view', 'service:network:view'],
      }).nodeCountry,
    ).toBe('Germany');
  });
  it('does not invent a location for unassigned nodes or missing locations', () => {
    expect(toServiceSummary({ ...row, node: null }).nodeCountry).toBeNull();
    expect(
      toServiceSummary({ ...row, node: { ...row.node!, location: null } })
        .nodeCountry,
    ).toBeNull();
  });
});
