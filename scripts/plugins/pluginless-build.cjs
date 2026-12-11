const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { panelRoot, inside, readLock, generate } = require('./composition.cjs');

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, CI: 'true' } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (${result.status})`);
}
function buildPluginless(source = panelRoot) {
  const lock = readLock(source);
  const isolatedRoot = path.join(source, 'local-data');
  fs.mkdirSync(isolatedRoot, { recursive: true });
  const temp = fs.mkdtempSync(path.join(isolatedRoot, 'pluginless-'));
  const excluded = new Set(['node_modules', '.git', 'dist', 'coverage', '.cache', 'local-data', '.env']);
  // An ordinary source copy, with no Git commands and no shared output directories.
  for (const relative of ['apps', 'packages', 'scripts', 'plugins', 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'tsconfig.base.json']) {
    fs.cpSync(path.join(source, relative), path.join(temp, relative), { recursive: true, dereference: false, filter: file => !excluded.has(path.basename(file)) && path.resolve(file) !== path.resolve(source, 'apps/backend/storage') && !path.basename(file).startsWith('.env.') && !file.endsWith('.tsbuildinfo') });
  }
  const dependencyRoots = ['', 'apps/backend', 'apps/frontend', 'packages/types'];
  for (const relative of dependencyRoots) {
    const dependency = path.join(source, relative, 'node_modules');
    if (!fs.existsSync(dependency)) continue;
    const destination = path.join(temp, relative, 'node_modules');
    fs.mkdirSync(destination, { recursive: true });
    for (const name of fs.readdirSync(dependency)) {
      // Tool caches must be created locally; linking them would mutate dependency storage.
      if (name.startsWith('.') && name !== '.pnpm') continue;
      if (name === '@shared') {
        fs.mkdirSync(path.join(destination, name), { recursive: true });
        for (const child of fs.readdirSync(path.join(dependency, name))) {
          const target = child === 'types' ? path.join(temp, 'packages/types') : fs.realpathSync(path.join(dependency, name, child));
          fs.symlinkSync(target, path.join(destination, name, child), process.platform === 'win32' ? 'junction' : 'dir');
        }
      } else {
        const target = fs.realpathSync(path.join(dependency, name));
        if (!fs.statSync(target).isDirectory()) continue;
        fs.symlinkSync(target, path.join(destination, name), process.platform === 'win32' ? (fs.statSync(target).isDirectory() ? 'junction' : 'file') : undefined);
      }
    }
  }
  const ownedRoots = lock.plugins.flatMap(p => p.roots);
  for (const relative of ownedRoots) {
    const target = inside(temp, relative);
    fs.rmSync(target, { recursive: true, force: true });
    if (fs.existsSync(target)) throw new Error(`Plugin source remains in isolated build: ${relative}`);
  }
  generate(temp, { withoutPlugins: true });
  // Resolve tools once; their dependencies remain shared, all compiler outputs stay in temp.
  const tsc = require.resolve('typescript/bin/tsc', { paths: [path.join(source, 'apps/backend')] });
  const alias = require.resolve('tsc-alias/dist/bin/index.js', { paths: [path.join(source, 'apps/backend')] });
  const vite = path.join(path.dirname(require.resolve('vite/package.json', { paths: [path.join(source, 'apps/frontend')] })), 'bin/vite.js');
  run(process.execPath, [tsc, '-b', 'packages/types/tsconfig.json'], temp);
  run(process.execPath, [tsc, '-b', 'tsconfig.build.json'], path.join(temp, 'apps/backend'));
  run(process.execPath, [alias, '-p', 'tsconfig.build.json'], path.join(temp, 'apps/backend'));
  run(process.execPath, [tsc, '-b', 'tsconfig.build.json'], path.join(temp, 'apps/frontend'));
  run(process.execPath, [vite, 'build'], path.join(temp, 'apps/frontend'));
  const modules = require(path.join(temp, 'apps/backend/dist/src/plugins/generated-modules.js'));
  const entries = require(path.join(temp, 'apps/backend/dist/src/plugins/generated.js'));
  if (modules.backendPluginModules.length || entries.backendPlugins.length) throw new Error('Pluginless compiled composition is not empty');
  if (!fs.existsSync(path.join(temp, 'apps/frontend/dist/index.html')) || !fs.existsSync(path.join(temp, 'apps/backend/dist/src/main.js'))) throw new Error('Panel build artifacts are missing');
  run(process.execPath, [path.join(source, 'scripts/plugins/pluginless-smoke.cjs'), path.join(temp, 'apps/backend/dist/src')], temp);
  console.log(`PASS: actual backend and frontend production builds without physical plugin roots (${temp})`);
  return temp;
}
if (require.main === module) { try { buildPluginless(); } catch (error) { console.error(error.stack || error.message); process.exitCode = 1; } }
module.exports = { buildPluginless };
