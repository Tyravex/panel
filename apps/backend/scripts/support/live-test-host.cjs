const fs = require('node:fs');
const path = require('node:path');
const {
  backend,
  directory,
  openLocalPanel,
  readRun,
  saveRun,
} = require('./local-panel-context.cjs');
const db = openLocalPanel();
const load = (file) => require(path.join(backend, 'dist/src', file));
const { Test } = require(path.join(backend, 'node_modules/@nestjs/testing'));
const { ValidationPipe } = require(
  path.join(backend, 'node_modules/@nestjs/common'),
);
const { AppModule } = load('app.module.js');
const { PrismaService } = load('prisma/prisma.service.js');
const { ServiceCommandWorker } = load('modules/jobs/service-command.worker.js');
const { ServiceWorkspaceBroker } = load(
  'modules/services/workspace/service-workspace.broker.js',
);
const { NodesService } = load('modules/nodes/nodes.service.js');
const { AgentCommandsService } = load(
  'modules/nodes/transport/commands/agent-commands.service.js',
);
const { AgentWebSocketLifecycle } = load(
  'modules/nodes/transport/websocket/agent-websocket.lifecycle.js',
);
const { createAgentTlsListener, listenAgentTls } = load(
  'infrastructure/http/agent-tls-listener.js',
);
let app, tls, workerTimer, stopTimer;
let closing = false;

// Keep production dispatch logic, but bound both source queries to owned service IDs.
function scopedWorkerDatabase() {
  return new Proxy(db, {
    get(target, property) {
      const value = Reflect.get(target, property);
      if (property !== 'job' && property !== 'agentCommand')
        return typeof value === 'function' ? value.bind(target) : value;
      return new Proxy(value, {
        get(model, method) {
          if (method === 'findMany')
            return async (args) => {
              const ids = readRun().serviceIds;
              if (!ids.length) return [];
              return model.findMany({
                ...args,
                where: { AND: [args?.where ?? {}, { serviceId: { in: ids } }] },
              });
            };
          const original = Reflect.get(model, method);
          return typeof original === 'function'
            ? original.bind(model)
            : original;
        },
      });
    },
  });
}

async function close() {
  if (closing) return;
  closing = true;
  clearInterval(workerTimer);
  clearInterval(stopTimer);
  if (app) await app.close();
  if (tls?.server.listening)
    await new Promise((resolve) => tls.server.close(resolve));
  await db.$disconnect();
  console.log('PASS: Closed the owned loopback test API');
}

async function main() {
  const run = readRun();
  const source = fs.readFileSync('D:/GitHub/Tyravex/agent/config.yml', 'utf8');
  const nodeSection = /^node:\s*\r?\n([\s\S]*?)(?=^\S|$(?![\s\S]))/m.exec(
    source,
  )?.[1];
  const nodeId = /^\s+id:\s*["']?([a-zA-Z0-9_-]+)/m.exec(
    nodeSection ?? '',
  )?.[1];
  if (
    !nodeId ||
    !(await db.node.findUnique({ where: { id: nodeId }, select: { id: true } }))
  )
    throw Error('Existing local agent node could not be verified');
  run.nodeId = nodeId;
  run.hostPid = process.pid;
  saveRun(run);
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(db);
  for (const [file, name] of [
    [
      'modules/service-schedules/service-schedules.worker.js',
      'ServiceSchedulesWorker',
    ],
    [
      'modules/eggs/settings/official-egg-update.worker.js',
      'OfficialEggUpdateWorker',
    ],
    ['modules/domains/domain-worker.js', 'DomainWorker'],
    [
      'modules/nodes/services/node-heartbeat-monitor.service.js',
      'NodeHeartbeatMonitorService',
    ],
  ])
    builder = builder
      .overrideProvider(load(file)[name])
      .useValue(
        name === 'NodeHeartbeatMonitorService'
          ? { expireStaleNodes: async () => {} }
          : {},
      );
  builder = builder.overrideProvider(ServiceWorkspaceBroker).useFactory({
    factory: (prisma, nodes, agent) => {
      const broker = new ServiceWorkspaceBroker(prisma, nodes, agent);
      // Do not recover or change operations belonging to the user's existing services.
      broker.onModuleInit = async () => {};
      return broker;
    },
    inject: [PrismaService, NodesService, AgentWebSocketLifecycle],
  });
  builder = builder.overrideProvider(ServiceCommandWorker).useFactory({
    factory: (commands, transport) => {
      const worker = new ServiceCommandWorker(
        scopedWorkerDatabase(),
        commands,
        transport,
      );
      worker.onModuleInit = () => {};
      return worker;
    },
    inject: [AgentCommandsService, AgentWebSocketLifecycle],
  });
  const module = await builder.compile();
  app = module.createNestApplication({ logger: ['error', 'warn'] });
  app.use(require(path.join(backend, 'node_modules/cookie-parser'))());
  app.use(
    load('modules/services/workspace/workspace-body-parser.js')
      .workspaceBodyParser,
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // The temporary host accepts only the two test account identities and existing Agent endpoints.
  app.use((req, res, next) => {
    if (
      req.path.startsWith('/agent/') ||
      req.path === `/nodes/${nodeId}/heartbeat`
    )
      return next();
    const bearer = req.headers.authorization?.replace(/^Bearer /, '');
    const payload = bearer
      ? require(path.join(backend, 'node_modules/jsonwebtoken')).decode(bearer)
      : null;
    if (![run.ownerId, run.staffId].includes(Number(payload?.sub)))
      return res.status(403).json({ message: 'TEMPORARY_TEST_HOST' });
    next();
  });
  tls = createAgentTlsListener(app.getHttpAdapter().getInstance());
  if (!tls)
    throw Error(
      'The configured local Agent requires its existing verified TLS listener',
    );
  tls.host = '127.0.0.1';
  await app.init();
  app.get(AgentWebSocketLifecycle).attach(tls.server);
  await app.listen(3000, '127.0.0.1');
  await listenAgentTls(tls);
  const worker = app.get(ServiceCommandWorker);
  workerTimer = setInterval(() => void worker.tick(), 1000);
  stopTimer = setInterval(() => {
    if (fs.existsSync(path.join(directory, 'stop-host'))) void close();
  }, 250);
  console.log(
    'PASS: Owned test API listening on 127.0.0.1:3000 with verified Agent TLS and scoped dispatch only',
  );
}
main().catch(async (error) => {
  console.error(error.message);
  process.exitCode = 1;
  await close();
});
process.once('SIGINT', () => void close());
process.once('SIGTERM', () => void close());
