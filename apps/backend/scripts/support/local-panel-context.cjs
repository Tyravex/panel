const fs = require('node:fs');
const path = require('node:path');

const backend = path.resolve(__dirname, '../..');
const workspace = path.resolve(backend, '../..');
const directory = path.join(workspace, 'local-data/support-live-validation');

function openLocalPanel() {
  if (!process.argv.includes('--confirm-local-panel'))
    throw Error('Explicit local panel database confirmation is required');
  Object.assign(
    process.env,
    require(path.join(backend, 'node_modules/dotenv')).parse(
      fs.readFileSync(path.join(backend, '.env')),
    ),
  );
  const target = new URL(process.env.DATABASE_URL);
  if (
    !['127.0.0.1', 'localhost'].includes(target.hostname) ||
    target.pathname !== '/tyravex'
  )
    throw Error('Refusing a non-local panel database');
  const { PrismaService } = require(
    path.join(backend, 'dist/src/prisma/prisma.service.js'),
  );
  fs.mkdirSync(directory, { recursive: true });
  return new PrismaService();
}

function saveRun(run) {
  if (
    run.kind !== 'tyravex-support-live-validation' ||
    !/^[a-f0-9-]{36}$/.test(run.runId)
  )
    throw Error('Invalid owned test run');
  fs.writeFileSync(
    path.join(directory, 'run.json'),
    JSON.stringify(run, null, 2),
  );
}

function readRun() {
  const run = JSON.parse(
    fs.readFileSync(path.join(directory, 'run.json'), 'utf8'),
  );
  if (
    run.kind !== 'tyravex-support-live-validation' ||
    !/^[a-f0-9-]{36}$/.test(run.runId)
  )
    throw Error('Invalid owned test run');
  return run;
}

async function tokenFor(db, userId, run) {
  const session = await db.session.create({
    data: { userId, expiresAt: new Date(Date.now() + 20 * 60000) },
  });
  run.sessionIds.push(session.id);
  saveRun(run);
  return require(path.join(backend, 'node_modules/jsonwebtoken')).sign(
    { sub: userId, sid: session.id, tokenType: 'access' },
    process.env.JWT_SECRET,
    { expiresIn: '20m' },
  );
}

async function request(method, route, token, body) {
  const response = await fetch(`http://127.0.0.1:3000${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(150000),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    const error = Error(
      `HTTP ${response.status}: ${route}: ${typeof data.message === 'string' ? data.message : 'Request failed'}`,
    );
    error.status = response.status;
    throw error;
  }
  return data;
}

module.exports = {
  backend,
  workspace,
  directory,
  openLocalPanel,
  saveRun,
  readRun,
  tokenFor,
  request,
};
