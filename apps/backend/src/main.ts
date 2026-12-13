import 'dotenv/config';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { HttpPerformanceMiddleware } from './infrastructure/observability/http-performance.middleware';
import { ValidationPipe } from '@nestjs/common';
import { runFirstSetup } from './modules/setup/setup.bootstrap';
import { waitForPanelReset } from './modules/system-settings/reset/reset-lifecycle';
import { runOfflineReset } from './modules/system-settings/reset/reset-executor';
import { workspaceBodyParser } from './modules/services/workspace/workspace-body-parser';
import { minecraftToolsBodyParser } from './modules/services/minecraft/tools/minecraft-tools-body-parser';
import { avatarBodyParser } from './modules/users/profile/avatar/avatar-body-parser';
import { getCorsOrigins } from './cors-origins';
import { validateJwtEnvironment } from './env-validation';
import { getRuntimeConfig } from './runtime-config';
import { getTrustedProxyAddresses } from './trusted-proxies';
import { AgentWebSocketLifecycle } from './modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { AgentCommandRecoveryService } from './modules/nodes/transport/commands/agent-command-recovery.service';
import {
  createAgentTlsListener,
  listenAgentTls,
  type AgentTlsListener,
} from './infrastructure/http/agent-tls-listener';

async function servePanel(): Promise<string> {
  // Validate critical secrets before initializing NestJS.
  validateJwtEnvironment();

  // Validate database configuration and listening port.
  const { port, bindHost } = getRuntimeConfig();
  await runFirstSetup(port, bindHost);
  const { AppModule } = await import('./app.module');

  const corsOrigins = getCorsOrigins();

  const trustedProxies = getTrustedProxyAddresses();
  const app = await NestFactory.create(AppModule);
  const httpApp = app.getHttpAdapter().getInstance() as Express;
  const httpServer = app.getHttpServer() as Server;
  const performanceMiddleware = app.get(HttpPerformanceMiddleware);
  app.use(performanceMiddleware.use.bind(performanceMiddleware));
  let agentTls: AgentTlsListener | null = null;
  if (trustedProxies.length) httpApp.set('trust proxy', trustedProxies);

  try {
    agentTls = createAgentTlsListener(httpApp);
    httpServer.once('close', () => agentTls?.server.close());
    // Reject unknown request fields and transform validated DTOs.
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    // Enable cookie parsing middleware.
    app.use(cookieParser());
    app.use(workspaceBodyParser);
    app.use(minecraftToolsBodyParser);
    app.use(avatarBodyParser);

    // Restrict credentialed cross-origin requests to configured origins.
    app.enableCors({
      origin: corsOrigins,
      credentials: true,
    });

    // Initialize NestJS providers and establish the Prisma connection
    // before attempting command recovery.
    await app.init();

    // Recover uncertain command outcomes before accepting any new
    // Agent WebSocket connections.
    //
    // Recovery never re-dispatches a command. If it fails, startup
    // must stop rather than allow new commands to race with recovery.
    const recovery = app.get(AgentCommandRecoveryService);
    const recoveryResult = await recovery.recoverAll();

    console.log('Agent command recovery completed:', recoveryResult);

    // Attach the Agent transport only after durable recovery succeeds.
    app.get(AgentWebSocketLifecycle).attach(agentTls?.server ?? httpServer);

    app.enableShutdownHooks();

    if (bindHost) await app.listen(port, bindHost);
    else await app.listen(port);
    if (agentTls) {
      await listenAgentTls(agentTls);
      console.log(
        `Agent HTTPS/WSS listener running on ${agentTls.host}:${agentTls.port}`,
      );
    }

    console.log(`Server running on port ${port}`);
    const resetId = await waitForPanelReset();
    // Disconnect agents before closing Prisma. Running service containers are not stopped.
    app.get(AgentWebSocketLifecycle).onApplicationShutdown();
    if (agentTls)
      await new Promise<void>((resolve) =>
        agentTls!.server.close(() => resolve()),
      );
    await app.close();
    return resetId;
  } catch (error) {
    agentTls?.server.close();
    await app.close();
    throw error;
  }
}

async function bootstrap() {
  for (;;) {
    const resetId = await servePanel();
    await runOfflineReset(resetId);
  }
}
void bootstrap();
