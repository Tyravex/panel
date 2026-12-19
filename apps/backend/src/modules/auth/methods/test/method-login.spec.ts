import type { Request, Response } from 'express';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { MethodLoginService } from '../method-login.service';
describe('login method MFA retries', () => {
  const original = process.env.PANEL_SECURITY_KEY;
  afterAll(() => {
    if (original === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = original;
  });
  it('does not consume the browser proof on an incorrect MFA code', async () => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 11).toString('base64');
    const challenges = {
      inspectMfa: jest.fn().mockResolvedValue({
        userId: 8,
        context: {
          source: { passkeyId: 'owned-key' },
          encryptedToken: encryptSecuritySecret(
            'native-mfa-proof',
            'method-mfa:8',
          ),
        },
      }),
      consume: jest.fn().mockResolvedValue({}),
    };
    const mfa = {
      completeLogin: jest
        .fn()
        .mockRejectedValueOnce(Error('MFA_CODE_INVALID'))
        .mockResolvedValueOnce(8),
    };
    const auth = {
      authenticatedUser: jest.fn().mockResolvedValue({ id: 8 }),
      login: jest.fn().mockResolvedValue({
        access_token: 'access',
        refresh_token: 'refresh',
      }),
    };
    const service = new MethodLoginService(
      {
        $transaction: (callback: (tx: unknown) => Promise<unknown>) =>
          callback({}),
      } as never,
      auth as never,
      mfa as never,
      {} as never,
      challenges as never,
    );
    const authorize = jest.spyOn(service, 'authorize').mockResolvedValue();
    const req = { get: () => undefined, socket: {} } as unknown as Request;
    const res = { cookie: jest.fn() } as unknown as Response;
    await expect(
      service.verifyMfa('proof', 'wrong', 'browser', req, res),
    ).rejects.toThrow('MFA_CODE_INVALID');
    expect(challenges.consume).not.toHaveBeenCalled();
    expect(auth.login).not.toHaveBeenCalled();
    await expect(
      service.verifyMfa('proof', 'correct', 'browser', req, res),
    ).resolves.toEqual({ success: true });
    expect(challenges.consume).toHaveBeenCalledTimes(1);
    expect(authorize).toHaveBeenCalledTimes(2);
    expect(auth.login).toHaveBeenCalledWith(
      { id: 8 },
      expect.objectContaining({
        mfaVerifiedAt: expect.any(Date) as unknown,
        authorize: expect.any(Function) as unknown,
      }),
    );
  });
});
