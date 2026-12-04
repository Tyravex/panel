import { NotFoundException } from '@nestjs/common';
import { ServiceOwnerInstallationController } from '../configuration/service-owner-installation.controller';
import type { ServicesService } from '../services.service';
import type { ServiceCompatibilityService } from '../configuration/service-compatibility.service';
import { SERVICE_PERMISSIONS } from '@shared/types';

describe('Owner installation readiness', () => {
  const services = { getUserService: jest.fn() };
  const compatibility = { get: jest.fn() };
  const controller = new ServiceOwnerInstallationController(
    services as unknown as ServicesService,
    compatibility as unknown as ServiceCompatibilityService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    services.getUserService.mockResolvedValue({
      id: 'service-1',
      access: {
        serviceId: 'service-1',
        ownerId: 7,
        isOwner: true,
        permissions: [...SERVICE_PERMISSIONS],
      },
    });
  });
  it('checks ownership and exposes only readiness metadata', async () => {
    compatibility.get.mockResolvedValue({
      ready: false,
      startReady: false,
      startBlockers: ['REQUIRED_VARIABLES_MISSING'],
      canKill: false,
      blockers: ['REQUIRED_VARIABLES_MISSING'],
      missingVariables: ['TOKEN'],
      catalog: { internal: true },
      agentCapabilities: ['internal'],
    });
    await expect(
      controller.get('service-1', { user: { id: 7 } }),
    ).resolves.toEqual({
      ready: false,
      startReady: false,
      startBlockers: ['REQUIRED_VARIABLES_MISSING'],
      canKill: false,
      blockers: ['REQUIRED_VARIABLES_MISSING'],
      missingVariables: ['TOKEN'],
    });
    expect(services.getUserService).toHaveBeenCalledWith('service-1', 7);
    expect(services.getUserService).toHaveBeenCalledTimes(2);
  });
  it('rejects another owner before reading environment metadata', async () => {
    services.getUserService.mockRejectedValue(new NotFoundException());
    await expect(
      controller.get('service-1', { user: { id: 8 } }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(compatibility.get).not.toHaveBeenCalled();
  });
  it('rejects a basic-only viewer before performing compatibility reads', async () => {
    services.getUserService.mockResolvedValue({
      id: 'service-1',
      access: { permissions: ['service:view'] },
    });
    await expect(
      controller.get('service-1', { user: { id: 7 } }),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
    expect(compatibility.get).not.toHaveBeenCalled();
  });
  it('rejects delivery if operation access is revoked during compatibility reads', async () => {
    services.getUserService
      .mockResolvedValueOnce({
        id: 'service-1',
        access: { permissions: ['service:view', 'service:power:start'] },
      })
      .mockResolvedValue({
        id: 'service-1',
        access: { permissions: ['service:view'] },
      });
    compatibility.get.mockResolvedValue({
      ready: true,
      blockers: [],
      startReady: true,
      startBlockers: [],
      missingVariables: [],
      canKill: true,
    });
    await expect(
      controller.get('service-1', { user: { id: 7 } }),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
});
