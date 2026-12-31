import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, type ChildProcess } from 'node:child_process';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import WebSocket from 'ws';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { SensitiveActionsService } from '../../security/sensitive-actions.service';
import { MethodChallengesService } from '../method-challenges.service';
import { MethodSettingsService } from '../method-settings.service';
import { PasskeysService } from '../passkeys.service';
import { browserBinding } from '../method-policy';
import { waitForBrowserExit } from './helpers/browser-process';
const databaseUrl = requireIntegrationDatabase();
const binary = [
  process.env.TYRAVEX_WEBAUTHN_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((value): value is string => !!value && existsSync(value));
const browserTest = binary ? it : it.skip;
browserTest(
  'registers and verifies a real browser passkey, then rejects replay',
  async () => {
    const previous = {
      database: process.env.DATABASE_URL,
      url: process.env.PANEL_PUBLIC_URL,
    };
    process.env.DATABASE_URL = databaseUrl;
    const db = new PrismaService();
    let actor: number | undefined,
      server: Server | undefined,
      child: ChildProcess | undefined,
      socket: WebSocket | undefined;
    let testError: unknown;
    // Fresh CI checkouts have no ignored local-data directory; own a unique OS temp profile.
    const profile = mkdtempSync(join(tmpdir(), 'tyravex-passkey-browser-'));
    const trace = (phase: string) => {
      if (process.env.TYRAVEX_WEBAUTHN_DIAGNOSTICS === '1')
        console.info(`Passkey fixture: ${phase}`);
    };
    const sleep = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    const complete = jest
      .fn<Promise<{ success: boolean }>, [number]>()
      .mockResolvedValue({ success: true });
    try {
      await db.$connect();
      trace('database connected');
      if (await db.authenticationMethodSettings.count())
        throw Error('REFUSE_EXISTING_SETTINGS');
      const marker = randomUUID();
      actor = (
        await db.user.create({
          data: {
            username: `passkey_${marker.slice(0, 8)}`,
            email: `${marker}@passkey.test.invalid`,
            password: await bcrypt.hash('fixture-password', 4),
          },
        })
      ).id;
      const session = (
        await db.session.create({
          data: { userId: actor, expiresAt: new Date(Date.now() + 3600000) },
        })
      ).id;
      const passkeys = new PasskeysService(
        db,
        new SensitiveActionsService(db, {
          consumeBucket: jest.fn().mockResolvedValue({ allowed: true }),
        } as never),
        new MethodChallengesService(db),
        new MethodSettingsService(db),
        { complete } as never,
      );
      const app = express();
      trace('account and session ready');
      app.use(express.json(), cookieParser());
      app.get('/', (_req, res) => {
        res
          .type('html')
          .send('<!doctype html><title>Tyravex isolated passkey test</title>');
      });
      app.post('/register/options', async (req, res) => {
        res.json(
          await passkeys.registration(
            actor!,
            session,
            'fixture-password',
            browserBinding(req, res),
            'Browser key',
          ),
        );
      });
      app.post('/register/verify', async (req, res) => {
        const body = req.body as {
          token: string;
          credential: Parameters<PasskeysService['register']>[3];
        };
        res.json(
          await passkeys.register(
            actor!,
            session,
            body.token,
            body.credential,
            browserBinding(req),
          ),
        );
      });
      app.post('/login/options', async (req, res) => {
        res.json(await passkeys.authentication(browserBinding(req, res)));
      });
      app.post('/login/verify', async (req, res) => {
        const body = req.body as {
          token: string;
          credential: Parameters<PasskeysService['authenticate']>[1];
        };
        res.json(
          await passkeys.authenticate(
            body.token,
            body.credential,
            browserBinding(req),
            req,
            res,
          ),
        );
      });
      app.use(
        (
          error: Error & { getStatus?: () => number },
          _req: express.Request,
          res: express.Response,
          _next: express.NextFunction,
        ) => {
          void _next;
          res
            .status(error.getStatus?.() ?? 500)
            .json({ message: error.message });
        },
      );
      server = await new Promise<Server>((resolve) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
      });
      const address = server.address();
      if (!address || typeof address === 'string')
        throw Error('LISTENER_FAILED');
      const origin = `http://localhost:${address.port}`;
      process.env.PANEL_PUBLIC_URL = origin;
      trace('HTTP server ready');
      await new MethodSettingsService(db).save(actor, true, 0);
      trace('method settings saved');
      let browserOutput = '';
      let browserFailure: Error | undefined;
      child = spawn(
        binary!,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          '--disable-background-networking',
          '--no-default-browser-check',
          // Edge's Windows compatibility relaunch otherwise detaches from the owned child.
          ...(process.platform === 'win32'
            ? ['--edge-skip-compat-layer-relaunch']
            : []),
          // Only the disposable Linux CI fixture visits this loopback-only test server.
          ...(process.platform === 'linux' &&
          process.env.GITHUB_ACTIONS === 'true'
            ? ['--no-sandbox', '--disable-dev-shm-usage']
            : []),
          '--remote-debugging-address=127.0.0.1',
          '--remote-debugging-port=0',
          `--user-data-dir=${profile}`,
          'about:blank',
        ],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
      );
      child.once('error', (error) => {
        browserFailure = error;
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        browserOutput = (browserOutput + chunk.toString('utf8')).slice(-4096);
      });
      // Shared CI runners may take longer to cold-start Chromium; never skip credential/replay checks.
      const activePort = join(profile, 'DevToolsActivePort');
      for (
        let attempt = 0;
        attempt < 600 && !existsSync(activePort);
        attempt++
      ) {
        if (
          browserFailure ||
          child.exitCode !== null ||
          child.signalCode !== null
        )
          break;
        await sleep(100);
      }
      if (!existsSync(activePort))
        throw new Error(
          `Passkey test browser did not become ready (exit ${child.exitCode}): ${browserFailure?.message ?? browserOutput}`,
        );
      const port = readFileSync(activePort, 'utf8').split('\n')[0];
      trace('browser debugging port ready');
      const pages = (await (
        await fetch(`http://127.0.0.1:${port}/json/list`)
      ).json()) as { type: string; webSocketDebuggerUrl: string }[];
      socket = new WebSocket(
        pages.find((page) => page.type === 'page')!.webSocketDebuggerUrl,
      );
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          socket!.terminate();
          reject(new Error('PASSKEY_TEST_BROWSER_CONNECTION_TIMEOUT'));
        }, 10000);
        socket!.once('open', () => {
          clearTimeout(timer);
          resolve();
        });
        socket!.once('error', (error) => {
          clearTimeout(timer);
          reject(error);
        });
      });
      let sequence = 0;
      trace('CDP connected');
      const pending = new Map<
        number,
        {
          resolve: (value: Record<string, unknown>) => void;
          reject: (reason: Error) => void;
          timer: ReturnType<typeof setTimeout>;
        }
      >();
      socket.on('message', (raw) => {
        const message = JSON.parse(
          (Array.isArray(raw)
            ? Buffer.concat(raw)
            : Buffer.from(raw as ArrayBuffer)
          ).toString(),
        ) as {
          id: number;
          result?: Record<string, unknown>;
          error?: unknown;
        };
        const waiter = pending.get(message.id);
        if (!waiter) return;
        pending.delete(message.id);
        clearTimeout(waiter.timer);
        if (message.error) waiter.reject(new Error('CDP_COMMAND_FAILED'));
        else waiter.resolve(message.result ?? {});
      });
      const send = (method: string, params: Record<string, unknown> = {}) =>
        new Promise<Record<string, unknown>>((resolve, reject) => {
          const id = ++sequence;
          const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error(`CDP_TIMEOUT:${method}`));
          }, 15000);
          pending.set(id, { resolve, reject, timer });
          socket!.send(JSON.stringify({ id, method, params }));
        });
      await send('Page.enable');
      trace('page enabled');
      await send('Runtime.enable');
      await send('WebAuthn.enable');
      await send('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2',
          transport: 'internal',
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      });
      await send('Page.navigate', { url: origin });
      trace('page navigation sent');
      await sleep(500);
      const response = await send('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
        expression: `(async()=>{
   const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body??{})});const data=await r.json();if(!r.ok)throw Error(data.message);return data;};
   const registration=await post('/register/options');
   const key=await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(registration.options)});
   await post('/register/verify',{token:registration.token,credential:key.toJSON()});
   const login=await post('/login/options');const assertion=await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(login.options)});
   const body={token:login.token,credential:assertion.toJSON()};const success=await post('/login/verify',body);
   const replay=await fetch('/login/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
   return {success:success.success,replay:replay.status};
  })()`,
      });
      if (response.exceptionDetails)
        throw Error(JSON.stringify(response.exceptionDetails));
      expect((response.result as { value: unknown }).value).toEqual({
        success: true,
        replay: 401,
      });
      expect(complete).toHaveBeenCalledTimes(1);
      trace('credential and replay assertions passed');
      expect(complete.mock.calls[0][0]).toBe(actor);
      expect(await db.userPasskey.count({ where: { userId: actor } })).toBe(1);
      await send('Browser.close').catch(() => undefined);
    } catch (error) {
      testError = error;
      trace(error instanceof Error ? error.message : 'browser test failed');
      throw error;
    } finally {
      trace('cleanup starting');
      socket?.terminate();
      if (child && child.exitCode === null && child.signalCode === null) {
        // Chromium can retain profile files while its browser process is shutting down.
        await waitForBrowserExit(child, 2000);
        if (child.exitCode === null && child.signalCode === null) {
          child.kill();
          await waitForBrowserExit(child, 2000);
        }
      }
      child?.stderr?.destroy();
      trace('browser closed');
      if (server) {
        // The isolated browser can leave HTTP keep-alive connections after closing CDP.
        server.closeAllConnections();
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
      if (actor) {
        trace('HTTP server closed');
        await db.adminAuditLog.deleteMany({ where: { actorId: actor } });
        await db.authenticationMethodSettings.deleteMany();
        await db.user.delete({ where: { id: actor } });
      }
      await db.$disconnect();
      trace('database disconnected');
      for (const [key, value] of Object.entries({
        DATABASE_URL: previous.database,
        PANEL_PUBLIC_URL: previous.url,
      })) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 8,
        retryDelay: 100,
      }).catch((error: unknown) => {
        if (!testError) throw error;
        // Keep the original browser failure visible instead of masking it with a profile lock.
        console.warn(
          'Passkey fixture profile cleanup failed after browser startup failure.',
        );
      });
    }
  },
  120000,
);
