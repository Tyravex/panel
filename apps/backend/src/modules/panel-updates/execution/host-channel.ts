import { Injectable } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import type {
  PanelUpdateExecutorStatus,
  PanelUpdateOperation,
} from '@shared/types';

interface HostProtocol {
  phases: string[];
  safePath(path: string): string;
  keyFromFile(path: string): string;
  message(path: string, key: string, purpose: string): Record<string, unknown>;
  seal(value: unknown, key: string, purpose: string): unknown;
  writeJSON(path: string, value: unknown, exclusive?: boolean): void;
  inWindow(policy: unknown, now?: Date): boolean;
}
// Host protocol has one implementation shared with the standalone Node executor.
export function hostProtocol(): HostProtocol {
  return createRequire(resolve(process.cwd(), 'package.json'))(
    resolve(process.cwd(), '../../deployment/updater/protocol.cjs'),
  ) as HostProtocol;
}
@Injectable()
export class PanelUpdateHostChannel {
  configured() {
    return !!process.env.PANEL_UPDATER_DIRECTORY;
  }
  private connection() {
    const protocol = hostProtocol(),
      raw = process.env.PANEL_UPDATER_KEY;
    const key =
      raw && /^[a-f0-9]{64}$/.test(raw)
        ? raw
        : protocol.keyFromFile(process.env.PANEL_UPDATER_KEY_FILE ?? '');
    const directory = protocol.safePath(
      process.env.PANEL_UPDATER_DIRECTORY ?? '',
    );
    const deploymentId = process.env.PANEL_UPDATER_DEPLOYMENT_ID ?? '';
    if (!/^[a-f0-9-]{36}$/.test(deploymentId))
      throw Error('UPDATER_CONFIGURATION_INVALID');
    return { protocol, key, directory, deploymentId };
  }
  status(): PanelUpdateExecutorStatus {
    if (!this.configured())
      return { available: false, reason: 'EXECUTOR_NOT_CONFIGURED' };
    try {
      const { protocol, key, directory, deploymentId } = this.connection();
      const data = protocol.message(
        join(directory, 'heartbeat.json'),
        key,
        'heartbeat',
      );
      if (
        data.deploymentId !== deploymentId ||
        typeof data.updatedAt !== 'number' ||
        data.updatedAt > Date.now() + 30000 ||
        Date.now() - data.updatedAt > 20000
      )
        return {
          available: false,
          reason: 'EXECUTOR_OFFLINE',
          ...(typeof data.updatedAt === 'number' &&
          Number.isFinite(data.updatedAt) &&
          data.updatedAt > 0 &&
          data.updatedAt <= Date.now()
            ? { lastContact: new Date(data.updatedAt).toISOString() }
            : {}),
        };
      const details = {
        lastContact: new Date(data.updatedAt).toISOString(),
        managed: data.managed === true,
        ...(typeof data.retryAt === 'number' &&
        Number.isFinite(data.retryAt) &&
        data.retryAt > Date.now() &&
        data.retryAt < Date.now() + 120000
          ? { retryAt: new Date(data.retryAt).toISOString() }
          : {}),
      };
      if (data.reason === 'UPDATE_RECOVERY_REQUIRED')
        return {
          available: false,
          reason: 'UPDATE_RECOVERY_REQUIRED',
          ...details,
        };
      if (
        data.reason === 'EXECUTOR_WAITING_DOCKER' ||
        data.reason === 'EXECUTOR_STORAGE_UNAVAILABLE' ||
        data.reason === 'EXECUTOR_NODE_UNSUPPORTED'
      )
        return { available: false, reason: data.reason, ...details };
      if (
        data.ready !== true ||
        !['docker', 'native'].includes(String(data.mode))
      )
        return { available: false, reason: 'EXECUTOR_INVALID' };
      return {
        available: true,
        reason: 'READY',
        mode: data.mode as 'docker' | 'native',
        busy: data.busy === true,
        ...details,
      };
    } catch {
      return { available: false, reason: 'EXECUTOR_INVALID' };
    }
  }
  send(
    id: string,
    operation: PanelUpdateOperation,
    version: string,
    payload: Record<string, unknown>,
  ) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('UPDATER_REQUEST_INVALID');
    const { protocol, key, directory, deploymentId } = this.connection();
    const data = {
      ...payload,
      format: 1,
      deploymentId,
      id,
      operation,
      version,
      createdAt: Date.now(),
    };
    protocol.writeJSON(
      join(directory, id + '.request.json'),
      protocol.seal(data, key, 'request'),
      true,
    );
  }
  state(id: string): Record<string, unknown> | null {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('UPDATER_REQUEST_INVALID');
    const { protocol, key, directory, deploymentId } = this.connection(),
      file = join(directory, id + '.state.json');
    if (!existsSync(file)) return null;
    const state = protocol.message(file, key, 'state');
    if (
      state.id !== id ||
      state.deploymentId !== deploymentId ||
      !Number.isSafeInteger(state.updatedAt)
    )
      throw Error('UPDATER_MESSAGE_INVALID');
    return state;
  }
}
