import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { SystemTaskWorker } from '@/modules/system-settings/operations/system-task.worker';

describe('Notification e-mail durable worker dispatch', () => {
  const previousKey = process.env.PANEL_SECURITY_KEY;
  beforeAll(() => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 42).toString('base64');
  });
  afterAll(() => {
    if (previousKey === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = previousKey;
  });

  it.each([false, true])(
    'dispatches encrypted work and records a safe terminal result (SMTP failure: %s)',
    async (failure) => {
      const payload = { userId: 7, notificationId: 31, occurrences: 2 };
      const id = 'notification-mail-worker-test';
      const task = {
        id,
        kind: 'NOTIFICATION_EMAIL',
        actorId: 7,
        payload: null,
        encryptedPayload: encryptSecuritySecret(
          JSON.stringify(payload),
          `system-task:${id}`,
        ),
      };
      let completed!: (value: unknown) => void;
      const done = new Promise((accept) => {
        completed = accept;
      });
      const updateMany = jest
        .fn()
        .mockImplementation(
          (args: { where?: { id?: string }; data?: { status?: string } }) => {
            if (
              args.where?.id === id &&
              ['SUCCEEDED', 'FAILED'].includes(args.data?.status ?? '')
            )
              completed(args);
            return Promise.resolve({ count: 1 });
          },
        );
      const tx = {
        $queryRaw: jest
          .fn()
          .mockResolvedValueOnce([{ id }])
          .mockResolvedValue([]),
        systemTask: { update: jest.fn().mockResolvedValue(task), updateMany },
      };
      const db = {
        $transaction: jest
          .fn()
          .mockImplementation((callback: (value: typeof tx) => unknown) =>
            callback(tx),
          ),
        systemTask: { updateMany },
      };
      const mail = { sendText: jest.fn() };
      const deliver = failure
        ? jest.fn().mockRejectedValue(new Error('SMTP_DELIVERY_FAILED'))
        : jest.fn().mockResolvedValue({ delivered: true });
      const configuration = {
        read: jest.fn().mockResolvedValue({
          value: { enabled: false, historyRetentionDays: 0 },
        }),
      };
      const worker = new SystemTaskWorker(
        db as never,
        {} as never,
        configuration as never,
        {} as never,
        mail as never,
        {} as never,
        {} as never,
        {} as never,
        { deliver } as never,
      );
      try {
        await worker.tick();
        const terminal = await done;
        expect(deliver).toHaveBeenCalledTimes(1);
        expect(deliver).toHaveBeenCalledWith(payload, expect.any(AbortSignal));
        expect(terminal).toMatchObject({
          where: { id, status: 'RUNNING' },
          data: failure
            ? {
                status: 'FAILED',
                errorCode: 'SMTP_DELIVERY_FAILED',
                encryptedPayload: null,
              }
            : {
                status: 'SUCCEEDED',
                result: { delivered: true },
                encryptedPayload: null,
              },
        });
        expect(mail.sendText).not.toHaveBeenCalled();
        const secondTick = worker.tick();
        await secondTick;
        expect(deliver).toHaveBeenCalledTimes(1);
      } finally {
        await worker.onModuleDestroy();
      }
    },
  );
});
