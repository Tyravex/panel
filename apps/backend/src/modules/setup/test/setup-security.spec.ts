import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setupInput } from '../setup.input';
import { isFreshInstallation } from '../setup-state';
import { matchesSetupToken, setupTokenDigest } from '../setup-token';
import { SetupGuard } from '../setup.guard';

const valid = {
  owner: {
    username: 'owner',
    email: 'owner@example.test',
    password: 'a-strong-password',
  },
  panelName: 'Tyravex',
  language: 'pl',
  timeZone: 'Europe/Warsaw',
  registrationEnabled: false,
  defaultRole: 'User',
};

describe('first-run input and token protection', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tyravex-setup-security-'));
  const tokenFile = join(directory, 'token');
  const token = 'ab'.repeat(32);
  const previous = process.env.TYRAVEX_SETUP_TOKEN_FILE;
  beforeAll(() => {
    writeFileSync(tokenFile, token, { mode: 0o600 });
    process.env.TYRAVEX_SETUP_TOKEN_FILE = tokenFile;
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.TYRAVEX_SETUP_TOKEN_FILE;
    else process.env.TYRAVEX_SETUP_TOKEN_FILE = previous;
    rmSync(directory, { recursive: true, force: true });
  });
  it('accepts explicit safe defaults without accepting extra permissions or owner fields', () => {
    expect(setupInput(valid)).toMatchObject(valid);
    for (const input of [
      { ...valid, defaultRole: 'Owner' },
      { ...valid, permissions: ['*'] },
      { ...valid, owner: { ...valid.owner, roles: ['Owner'] } },
      { ...valid, timeZone: 'invalid/zone' },
      { ...valid, panelName: '<script>' },
      { ...valid, registrationEnabled: 'true' },
    ])
      expect(() => setupInput(input)).toThrow(BadRequestException);
  });
  it('rejects passwords that bcrypt would truncate by UTF-8 bytes', () => {
    expect(() =>
      setupInput({
        ...valid,
        owner: { ...valid.owner, password: 'ą'.repeat(37) },
      }),
    ).toThrow();
  });
  it('compares only a bounded token digest and rejects malformed tokens and unsafe paths', () => {
    const digest = setupTokenDigest(tokenFile);
    expect(matchesSetupToken(token, digest)).toBe(true);
    expect(matchesSetupToken('cd'.repeat(32), digest)).toBe(false);
    expect(matchesSetupToken([token], digest)).toBe(false);
    expect(matchesSetupToken('a'.repeat(10000), digest)).toBe(false);
    expect(() => setupTokenDigest('relative/token')).toThrow();
  });
  it('limits protected requests before password hashing or database changes', () => {
    let now = 100000;
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
    const guard = new SetupGuard();
    const setHeader = jest.fn();
    const request = {
      ip: '127.0.0.1',
      socket: {},
      headers: { 'x-tyravex-setup-token': 'wrong' },
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ setHeader }),
      }),
    } as ExecutionContext;
    try {
      for (let i = 0; i < 12; i++)
        expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
      expect(setHeader).not.toHaveBeenCalled();
      request.headers['x-tyravex-setup-token'] = token;
      now += 18300;
      let limited: HttpException | undefined;
      try {
        guard.canActivate(context);
      } catch (error) {
        limited = error as HttpException;
      }
      expect(limited).toBeInstanceOf(HttpException);
      expect(limited?.getStatus()).toBe(429);
      expect(limited?.getResponse()).toEqual({
        statusCode: 429,
        message: 'SETUP_RATE_LIMITED',
        retryAfterSeconds: 42,
      });
      expect(setHeader).toHaveBeenLastCalledWith('Retry-After', '42');
      now += 42000;
      expect(guard.canActivate(context)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });
  it('returns the earliest retry time when the address tracking capacity is full', () => {
    let now = 100000;
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
    const guard = new SetupGuard(),
      setHeader = jest.fn();
    const request = {
      ip: '',
      socket: {},
      headers: { 'x-tyravex-setup-token': 'wrong' },
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ setHeader }),
      }),
    } as ExecutionContext;
    try {
      for (let i = 0; i < 500; i++) {
        request.ip = `test-address-${i}`;
        expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
      }
      now += 25000;
      request.ip = 'new-test-address';
      expect(() => guard.canActivate(context)).toThrow('SETUP_RATE_LIMITED');
      expect(setHeader).toHaveBeenLastCalledWith('Retry-After', '35');
      now += 35000;
      request.headers['x-tyravex-setup-token'] = token;
      expect(guard.canActivate(context)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('fresh installation eligibility', () => {
  const tx = (
    change: Partial<
      Record<
        'marker' | 'users' | 'services' | 'nodes' | 'initialized',
        boolean | number
      >
    > = {},
  ) =>
    ({
      panelInstallation: {
        findUnique: () => Promise.resolve(change.marker ? { id: 1 } : null),
      },
      panelSetting: {
        findUnique: () =>
          Promise.resolve(change.initialized ? { booleanValue: true } : null),
      },
      user: { count: () => Promise.resolve(change.users ?? 0) },
      service: { count: () => Promise.resolve(change.services ?? 0) },
      node: { count: () => Promise.resolve(change.nodes ?? 0) },
    }) as unknown as Prisma.TransactionClient;
  it('allows only a fresh, uninitialized database', async () => {
    expect(await isFreshInstallation(tx())).toBe(true);
  });
  it.each([
    { marker: true },
    { users: 1 },
    { services: 1 },
    { nodes: 1 },
    { initialized: true },
  ])('refuses existing state %j even if there is no Owner', async (state) => {
    expect(await isFreshInstallation(tx(state))).toBe(false);
  });
});
