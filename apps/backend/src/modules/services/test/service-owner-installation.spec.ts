import { NotFoundException } from '@nestjs/common';
import { ServiceOwnerInstallationController } from '../configuration/service-owner-installation.controller';
import type { ServicesService } from '../services.service';
import type { ServiceCompatibilityService } from '../configuration/service-compatibility.service';

describe('Owner installation readiness', () => {
  const services = { getUserService: jest.fn() }; const compatibility = { get: jest.fn() };
  const controller = new ServiceOwnerInstallationController(services as unknown as ServicesService, compatibility as unknown as ServiceCompatibilityService);
  beforeEach(() => { jest.resetAllMocks(); services.getUserService.mockResolvedValue({ id: 'service-1' }); });
  it('checks ownership and exposes only readiness metadata', async () => {
    compatibility.get.mockResolvedValue({ ready: false, blockers: ['REQUIRED_VARIABLES_MISSING'], missingVariables: ['TOKEN'], catalog: { internal: true }, agentCapabilities: ['internal'] });
    await expect(controller.get('service-1', { user: { id: 7 } })).resolves.toEqual({ ready: false, blockers: ['REQUIRED_VARIABLES_MISSING'], missingVariables: ['TOKEN'] });
    expect(services.getUserService).toHaveBeenCalledWith('service-1', 7);
  });
  it('rejects another owner before reading environment metadata', async () => {
    services.getUserService.mockRejectedValue(new NotFoundException());
    await expect(controller.get('service-1', { user: { id: 8 } })).rejects.toBeInstanceOf(NotFoundException);
    expect(compatibility.get).not.toHaveBeenCalled();
  });
});
