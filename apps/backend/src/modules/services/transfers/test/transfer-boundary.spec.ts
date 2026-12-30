import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import type { ServiceTransfer } from '@prisma/client';
import { RBAC_V2_PERMISSION_GROUPS } from '@shared/types';
import { agentSessionAuth } from '@/modules/nodes/transport/http/agent-session-auth';
import { validateWorkspaceRequest } from '../../workspace/workspace-contract';
import {
  exactTransferInput,
  publicTransfer,
  equalTransferPorts,
  retargetTransferConfiguration,
} from '../transfer-contract';
import { assertTransferIdle } from '../transfer-reservation';

describe('node transfer boundaries', () => {
  it('compares port values independently of JSONB property order and detects real changes', () => {
    const port = {
      name: 'game',
      protocol: 'tcp' as const,
      containerPort: 25565,
      hostPort: 26000,
    };
    expect(
      equalTransferPorts(
        [port],
        [
          {
            hostPort: 26000,
            containerPort: 25565,
            protocol: 'tcp',
            name: 'game',
          },
        ],
      ),
    ).toBe(true);
    expect(equalTransferPorts([port], [{ ...port, hostPort: 26001 }])).toBe(
      false,
    );
  });
  it('retargets Minecraft proxy snapshots without mutating source configuration', () => {
    const original = {
      nodeId: 'source',
      project: {
        kind: 'minecraft-proxy',
        hostPort: 25565,
        hostIp: '127.0.0.1',
      },
      network: [{ old: true }],
    };
    const result = retargetTransferConfiguration(original, 'target', [
      { name: 'proxy', protocol: 'tcp', hostPort: 26000, containerPort: 25565 },
    ]);
    expect(result.nodeId).toBe('target');
    expect(result.project).toEqual({
      kind: 'minecraft-proxy',
      hostPort: 26000,
    });
    expect(original.project.hostIp).toBe('127.0.0.1');
  });
  it('retargets native/Hytale allocation and requires the target Impostor address', () => {
    const port = {
      name: 'game',
      protocol: 'udp' as const,
      hostPort: 32171,
      containerPort: 32171,
    };
    for (const kind of ['native-game', 'hytale'])
      expect(
        retargetTransferConfiguration(
          { project: { kind, hostPort: 32170 } },
          'target',
          [port],
        ).project,
      ).toEqual({ kind, hostPort: 32171 });
    const source = {
      project: {
        kind: 'native-game',
        recipeId: 'impostor',
        hostPort: 32170,
        advertisedIp: '192.0.2.31',
      },
    };
    expect(() =>
      retargetTransferConfiguration(source, 'target', [port]),
    ).toThrow('NETWORK_ADVERTISED_IPV4_REQUIRED');
    expect(
      retargetTransferConfiguration(source, 'target', [port], '192.0.2.32')
        .project,
    ).toEqual({
      ...source.project,
      hostPort: 32171,
      advertisedIp: '192.0.2.32',
    });
    expect(source.project.advertisedIp).toBe('192.0.2.31');
  });
  it('requires a separate permission from changing the service owner', () => {
    expect(RBAC_V2_PERMISSION_GROUPS.services).toContain('service:migrate:any');
    expect(RBAC_V2_PERMISSION_GROUPS.services).toContain(
      'service:transfer:any',
    );
  });
  it.each([
    'transfer.prepare',
    'transfer.write',
    'transfer.activate',
    'transfer.abort',
  ])('rejects %s through ordinary user workspace commands', (operation) => {
    expect(() =>
      validateWorkspaceRequest(operation, { transfer: { id: 'injected' } }),
    ).toThrow();
  });
  it.each([
    null,
    [],
    { targetNodeId: 'node', token: 'secret' },
    { url: 'http://internal' },
  ])('rejects unknown client fields', (input) => {
    expect(() => exactTransferInput(input, ['targetNodeId'])).toThrow(
      BadRequestException,
    );
  });
  it.each([
    {
      secure: false,
      authorization: 'Bearer ' + 'a'.repeat(64),
      body: { sessionId: 'session' },
    },
    {
      secure: true,
      authorization: 'Bearer short',
      body: { sessionId: 'session' },
    },
    {
      secure: true,
      authorization: 'Bearer ' + 'a'.repeat(64),
      body: { sessionId: '' },
    },
    {
      secure: true,
      authorization: 'Bearer ' + 'a'.repeat(64),
      body: { sessionId: 'session', nodeId: 'other' },
    },
    { secure: true, authorization: 'Bearer ' + 'a'.repeat(64), body: [] },
  ])(
    'rejects unverified agent HTTP envelopes',
    ({ secure, authorization, body }) => {
      expect(() =>
        agentSessionAuth(
          { secure, headers: { authorization } } as Request,
          body,
        ),
      ).toThrow(ForbiddenException);
    },
  );
  it('accepts a strict TLS session envelope without returning other headers', () => {
    expect(
      agentSessionAuth(
        {
          secure: true,
          headers: { authorization: 'Bearer ' + 'b'.repeat(64) },
        } as Request,
        { sessionId: 'one' },
      ),
    ).toEqual({ token: 'b'.repeat(64), sessionId: 'one' });
  });
  it('never exposes encrypted state, environment or chunks in the public view', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    const row = {
      id: 'transfer',
      serviceId: 'service',
      sourceNodeId: 'source',
      targetNodeId: 'target',
      actorId: 123,
      status: 'PREPARED',
      phase: 'PREFLIGHT',
      plan: {
        sourcePorts: [],
        targetPorts: [],
        sourceEngine: 'private-engine',
        architecture: 'amd64',
      },
      stateEncrypted: 'private-state',
      requestEncrypted: 'private-chunk',
      copiedBytes: 4n,
      totalBytes: 8n,
      createdAt: now,
      updatedAt: now,
      expiresAt: now,
      cutoverAt: null,
      finishedAt: null,
      cancelRequested: false,
      copyBackups: false,
      errorCode: null,
    } as unknown as ServiceTransfer;
    const result = publicTransfer(row, 'Example');
    expect(result.copiedBytes).toBe(4);
    expect(JSON.stringify(result)).not.toMatch(
      /private-|actorId|stateEncrypted|requestEncrypted/,
    );
  });
  it('blocks mutations while an uncertain transfer retains its reservation', async () => {
    const db = {
      $queryRaw: jest.fn().mockResolvedValue([{ ready: true }]),
      serviceTransfer: { count: jest.fn().mockResolvedValue(1) },
    };
    await expect(assertTransferIdle(db as never, 'service')).rejects.toThrow(
      'SERVICE_TRANSFER_ACTIVE',
    );
    expect(db.serviceTransfer.count).toHaveBeenCalledWith({
      where: {
        serviceId: 'service',
        status: { in: ['QUEUED', 'RUNNING', 'UNKNOWN'] },
      },
    });
  });
  it('keeps older installations usable before the additive migration', async () => {
    const count = jest.fn();
    const db = {
      $queryRaw: jest.fn().mockResolvedValue([{ ready: false }]),
      serviceTransfer: { count },
    };
    await expect(
      assertTransferIdle(db as never, 'service'),
    ).resolves.toBeUndefined();
    expect(count).not.toHaveBeenCalled();
  });
});
