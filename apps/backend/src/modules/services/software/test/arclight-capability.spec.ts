import { SoftwarePlanService } from '../software-plan.service';

describe('Arclight planning capability boundary', () => {
  it.each(['CHANGE', 'RESET', 'REINSTALL', 'RESTORE', 'ADOPT'])(
    'rejects direct %s requests when the target installer is unavailable',
    async (action) => {
      const views = {
        get: jest.fn().mockResolvedValue({
          storageReady: true,
          installed: true,
          canManage: true,
          agentReady: true,
          active: null,
          engines: [{ id: 'arclight', available: false }],
        }),
        service: jest.fn().mockResolvedValue({}),
      };
      const service = new SoftwarePlanService(
        {} as never,
        views as never,
        {} as never,
        {} as never,
      );
      await expect(
        service.preview(1, 'test-service', {
          expectedUpdatedAt: new Date(0).toISOString(),
          action,
          target: {
            eggId: 'test-egg',
            engine: 'arclight',
            gameVersion: '1.21.1',
            management: 'MANAGED',
          },
          startAfter: false,
        } as never),
      ).rejects.toThrow('SOFTWARE_INSTALLER_UNAVAILABLE');
    },
  );
});
