const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const panelRoot = path.resolve(__dirname, '../..');
const lockPath = 'plugins/native-source.lock.json';
// Only this locally reviewed allowlist can select compiled code. Catalog/ZIP data cannot.
const reviewed = Object.freeze([
  { id: 'tyravex.support-center', key: 'support-center' },
  { id: 'tyravex.user-last-seen', key: 'user-last-seen' },
  { id: 'tyravex.discord-notifications', key: 'discord-notifications' },
  { id: 'tyravex.auth-discord', key: 'auth-discord' },
  { id: 'tyravex.auth-google', key: 'auth-google' },
]);
// Text source hashes are portable across Git LF/CRLF checkout settings.
const hash = (value) => crypto.createHash('sha256').update(value.toString().replace(/\r\n/g, '\n')).digest('hex');
const stableVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
function inside(root, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\\') || relative.split('/').some(v => !v || v === '.' || v === '..') || path.isAbsolute(relative)) throw new Error(`Unsafe source path: ${relative}`);
  const resolvedRoot = fs.realpathSync(root);
  const target = path.resolve(resolvedRoot, relative);
  if (!target.startsWith(resolvedRoot + path.sep)) throw new Error(`Source path escapes root: ${relative}`);
  let current = resolvedRoot;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error(`Symlink in source path: ${relative}`);
  }
  return target;
}
function list(root, prefix = '') {
  if (!fs.existsSync(path.join(root, prefix))) return [];
  const target = prefix ? inside(root, prefix) : fs.realpathSync(root);
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) throw new Error(`Symlink in inventory: ${prefix}`);
  if (!stat.isDirectory()) return [prefix];
  return fs.readdirSync(target).sort().flatMap(name => list(root, prefix ? `${prefix}/${name}` : name));
}
function rootsFor(plugin) {
  return [
    `apps/backend/src/plugins/${plugin.key}`,
    `apps/frontend/src/plugins/${plugin.key}`,
  ];
}
function validateLock(root, lock) {
  if (lock.schemaVersion !== 1 || lock.pluginApiVersion !== 1 || !Array.isArray(lock.plugins) || lock.plugins.length > reviewed.length) throw new Error('Unsupported reviewed source lock');
  const seen = new Set();
  for (const entry of lock.plugins) {
    const plugin = reviewed.find(p => p.id === entry.id && p.key === entry.key);
    if (!plugin || seen.has(entry.id)) throw new Error('Unreviewed or duplicate plugin in source lock');
    if (typeof entry.version !== 'string' || !stableVersion.test(entry.version)) throw new Error('Invalid reviewed plugin version');
    seen.add(entry.id);
    if (JSON.stringify(entry.roots) !== JSON.stringify(rootsFor(plugin)) || !Array.isArray(entry.files) || !entry.files.length) throw new Error('Unreviewed plugin source roots');
    let previous = '';
    for (const file of entry.files) {
      inside(root, file.path);
      if (!entry.roots.some(r => file.path.startsWith(r + '/')) || file.path <= previous || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Invalid reviewed source inventory');
      previous = file.path;
    }
    if (hash(JSON.stringify(entry.files)) !== entry.snapshotSha256) throw new Error('Reviewed source inventory digest differs');
  }
  return lock;
}
function readLock(root) {
  return validateLock(root, JSON.parse(fs.readFileSync(inside(root, lockPath), 'utf8')));
}
function verifyEntry(root, plugin) {
  const actual = plugin.roots.flatMap(r => list(root, r)).sort();
  if (JSON.stringify(actual) !== JSON.stringify(plugin.files.map(f => f.path))) throw new Error(`Unlisted or missing plugin source: ${plugin.id}`);
  for (const file of plugin.files) if (hash(fs.readFileSync(inside(root, file.path))) !== file.sha256) throw new Error(`Plugin source conflict: ${file.path}`);
  const manifests = ['backend', 'frontend'].map(app => JSON.parse(fs.readFileSync(inside(root, `apps/${app}/src/plugins/${plugin.key}/plugin.manifest.json`), 'utf8')));
  if (JSON.stringify(manifests[0]) !== JSON.stringify(manifests[1]) || manifests[0].id !== plugin.id || manifests[0].version !== plugin.version) throw new Error(`Canonical manifest mismatch: ${plugin.id}`);
  if (manifests[0].compatibility?.pluginApiVersion !== 1 || typeof manifests[0].compatibility.minimumPanelVersion !== 'string' || !stableVersion.test(manifests[0].compatibility.minimumPanelVersion)) throw new Error(`Invalid plugin API compatibility: ${plugin.id}`);
  return manifests[0];
}
function verify(root) {
  const lock = readLock(root);
  for (const plugin of lock.plugins) verifyEntry(root, plugin);
  return lock;
}
function output(entries, side) {
  const backend = side === 'backend';
  const type = backend ? 'BackendPluginEntry' : 'FrontendPluginDefinition';
  const sdk = backend ? '../modules/plugins/sdk/backend-plugin' : '../features/plugins/sdk/frontend-plugin';
  return `// Generated by scripts/plugins/composition.cjs. Review the source lock before regenerating.\nimport type { ${type} } from '${sdk}';\n${entries.map((p, i) => `import { ${side}Plugin as plugin${i} } from './${p.key}/entry';\n`).join('')}\nexport const ${side}Plugins: readonly ${type}[] = [${entries.map((_, i) => `plugin${i}`).join(', ')}];\n`;
}
function generate(root, { withoutPlugins = false, check = false } = {}) {
  const entries = withoutPlugins ? [] : verify(root).plugins;
  const outputs = {
    'apps/backend/src/plugins/generated.ts': output(entries, 'backend'),
    'apps/frontend/src/plugins/generated.ts': output(entries, 'frontend'),
    'apps/backend/src/plugins/generated-modules.ts': `// Generated by scripts/plugins/composition.cjs.\n${entries.map((p, i) => `import { backendPluginModule as plugin${i} } from './${p.key}/module';\n`).join('')}\nexport const backendPluginModules = [${entries.map((_, i) => `plugin${i}`).join(', ')}];\n`,
  };
  for (const [relative, content] of Object.entries(outputs)) {
    const target = inside(root, relative);
    if (check) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) throw new Error(`Generated composition differs: ${relative}`);
    } else { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, content); }
  }
  return outputs;
}
// Explicit local review step, never called by build or synchronization.
function capture(root) {
  const plugins = reviewed.map(plugin => {
    const roots = rootsFor(plugin);
    const manifest = JSON.parse(fs.readFileSync(inside(root, `${roots[0]}/plugin.manifest.json`), 'utf8'));
    const files = roots.flatMap(r => list(root, r)).sort().map(relative => ({ path: relative, sha256: hash(fs.readFileSync(inside(root, relative))) }));
    return { ...plugin, version: manifest.version, roots, snapshotSha256: hash(JSON.stringify(files)), files };
  });
  const lock = validateLock(root, { schemaVersion: 1, pluginApiVersion: 1, plugins });
  for (const plugin of plugins) verifyEntry(root, plugin);
  const target = inside(root, lockPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(lock, null, 2) + '\n');
}
function review(root, sourceRoot, selection = reviewed.map(p => p.key)) {
  const previous = readLock(root);
  if (!Array.isArray(selection) || new Set(selection).size !== selection.length || selection.some(key => !reviewed.some(p => p.key === key))) throw new Error('Unreviewed plugin selection');
  const plugins = reviewed.filter(p => selection.includes(p.key)).map(plugin => {
    const packageRoot = path.resolve(sourceRoot, 'integrations', plugin.key);
    const source = path.join(packageRoot, 'panel');
    const inventory = JSON.parse(fs.readFileSync(inside(packageRoot, 'source-lock.json'), 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(inside(packageRoot, 'manifest.json'), 'utf8'));
    if (inventory.schemaVersion !== 1 || inventory.pluginId !== plugin.id || inventory.version !== manifest.version || inventory.distribution !== 'native-source') throw new Error(`Invalid repository source lock: ${plugin.id}`);
    const entry = { ...plugin, version: manifest.version, roots: inventory.roots, snapshotSha256: inventory.snapshotSha256, files: inventory.files };
    validateLock(root, { schemaVersion: 1, pluginApiVersion: 1, plugins: [entry] });
    if (JSON.stringify(verifyEntry(source, entry)) !== JSON.stringify(manifest)) throw new Error(`Repository canonical manifest differs: ${plugin.id}`);
    return entry;
  });
  const nextPaths = new Set(plugins.flatMap(p => p.files.map(f => f.path)));
  const nextHashes = new Map(plugins.flatMap(p => p.files).map(f => [f.path, f.sha256]));
  const previousFiles = [...new Map([...(previous.previousFiles || []), ...previous.plugins.flatMap(p => p.files)].filter(f => nextHashes.get(f.path) !== f.sha256).map(f => [`${f.path}:${f.sha256}`, f])).values()].sort((a, b) => a.path.localeCompare(b.path));
  const retiredFiles = [...new Map([...(previous.retiredFiles || []), ...previous.plugins.flatMap(p => p.files)].filter(f => !nextPaths.has(f.path)).map(f => [f.path, f])).values()].sort((a, b) => a.path.localeCompare(b.path));
  const next = { schemaVersion: 1, pluginApiVersion: 1, previousFiles, retiredFiles, plugins };
  // This changes only the review artifact; synchronization separately checks every target.
  fs.writeFileSync(inside(root, lockPath), JSON.stringify(next, null, 2) + '\n');
  return next;
}
function sync(root, sourceRoot, apply = false) {
  const lock = readLock(root);
  const receiptPath = inside(root, 'local-data/native-plugins/source-receipt.json');
  const receiptBytes = fs.existsSync(receiptPath) ? fs.readFileSync(receiptPath) : null;
  const receipt = receiptBytes ? JSON.parse(receiptBytes) : null;
  if (receipt && (receipt.schemaVersion !== 1 || !Array.isArray(receipt.files))) throw new Error('Invalid source synchronization receipt');
  const previous = new Map();
  for (const file of [...(lock.previousFiles || []), ...(receipt?.files || [])]) {
    if (!previous.has(file.path)) previous.set(file.path, new Set());
    previous.get(file.path).add(file.sha256);
  }
  const contents = new Map();
  const targetHashes = new Map();
  for (const plugin of lock.plugins) {
    const source = path.resolve(sourceRoot, 'integrations', plugin.key, 'panel');
    const sourceFiles = list(source).sort();
    if (JSON.stringify(sourceFiles) !== JSON.stringify(plugin.files.map(f => f.path))) throw new Error(`Source repository inventory differs: ${plugin.id}`);
    for (const file of plugin.files) {
      const value = fs.readFileSync(inside(source, file.path));
      if (hash(value) !== file.sha256) throw new Error(`Unreviewed repository source: ${file.path}`);
      const target = inside(root, file.path);
      const current = fs.existsSync(target) ? hash(fs.readFileSync(target)) : null;
      if (current !== null && current !== file.sha256 && !previous.get(file.path)?.has(current)) throw new Error(`Local source conflict; no files written: ${file.path}`);
      targetHashes.set(file.path, current);
      contents.set(file.path, value);
    }
    const declared = new Set([...plugin.files, ...(lock.retiredFiles || [])].map(f => f.path));
    for (const rootPath of plugin.roots) {
      for (const actual of list(root, rootPath)) if (!declared.has(actual)) throw new Error(`Unlisted local source conflict; no files written: ${actual}`);
    }
  }
  const retired = new Map();
  const active = new Set(lock.plugins.flatMap(p => p.files.map(f => f.path)));
  for (const file of lock.retiredFiles || []) {
    if (!reviewed.some(p => rootsFor(p).some(r => file.path.startsWith(r + '/'))) || active.has(file.path) || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Unreviewed retired source path');
    const target = inside(root, file.path);
    if (!fs.existsSync(target)) continue;
    const value = fs.readFileSync(target);
    if (hash(value) !== file.sha256 && !previous.get(file.path)?.has(hash(value))) throw new Error(`Retired local source conflict; no files written: ${file.path}`);
    retired.set(file.path, value);
  }
  if (apply) {
    // Recheck all targets and sources immediately before any write.
    sync(root, sourceRoot, false);
    if ((fs.existsSync(receiptPath) ? hash(fs.readFileSync(receiptPath)) : null) !== (receiptBytes ? hash(receiptBytes) : null)) throw new Error('Source receipt changed since synchronization planning');
    for (const [relative, current] of targetHashes) {
      const target = inside(root, relative);
      if ((fs.existsSync(target) ? hash(fs.readFileSync(target)) : null) !== current) throw new Error('Target changed since synchronization planning');
    }
    for (const [relative, value] of retired) {
      const target = inside(root, relative);
      if (!fs.existsSync(target) || hash(fs.readFileSync(target)) !== hash(value)) throw new Error('Retired source changed since synchronization planning');
      const backup = inside(root, `local-data/native-plugins/retired/${hash(value)}/${relative}`);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      if (fs.existsSync(backup) && hash(fs.readFileSync(backup)) !== hash(value)) throw new Error('Retired source backup conflict');
      if (!fs.existsSync(backup)) fs.writeFileSync(backup, value, { flag: 'wx' });
    }
    for (const [relative, value] of contents) {
      const target = inside(root, relative);
      if (targetHashes.get(relative) === hash(value)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, value, { flag: targetHashes.get(relative) === null ? 'wx' : 'w' });
    }
    for (const [relative, value] of retired) {
      const target = inside(root, relative);
      if (hash(fs.readFileSync(target)) !== hash(value)) throw new Error('Retired source changed before removal');
      fs.unlinkSync(target);
    }
    verify(root);
    fs.mkdirSync(path.dirname(receiptPath), { recursive: true });
    fs.writeFileSync(receiptPath, JSON.stringify({ schemaVersion: 1, lockSha256: hash(fs.readFileSync(inside(root, lockPath))), plugins: lock.plugins.map(({ id, version, snapshotSha256 }) => ({ id, version, snapshotSha256 })), files: lock.plugins.flatMap(p => p.files) }, null, 2) + '\n');
  }
  return {
    sourceFiles: contents.size,
    changes: [...contents].filter(([relative, value]) => targetHashes.get(relative) !== hash(value)).map(([relative]) => ({ path: relative, state: targetHashes.get(relative) === null ? 'CREATE' : 'UPDATE' })),
    retired: [...retired.keys()],
  };
}
if (require.main === module) {
  try {
    const [command = 'check', ...args] = process.argv.slice(2);
    if (command === 'capture' && !args.length) capture(panelRoot);
    else if (command === 'review' && [2, 4].includes(args.length) && args[0] === '--source' && (args.length === 2 || args[2] === '--plugins')) review(panelRoot, args[1], args.length === 2 ? undefined : args[3] === 'none' ? [] : args[3].split(','));
    else if (command === 'check' && !args.length) { verify(panelRoot); generate(panelRoot, { check: true }); }
    else if (command === 'generate' && args.every(a => a === '--without-plugins')) generate(panelRoot, { withoutPlugins: args.includes('--without-plugins') });
    else if (command === 'sync' && args[0] === '--source' && args[1] && args.slice(2).every(a => a === '--apply')) {
      const proposal = sync(panelRoot, args[1], args.includes('--apply'));
      for (const change of proposal.changes) console.log(`${change.state}: ${change.path}`);
      for (const relative of proposal.retired) console.log(`RETIRE WITH BACKUP: ${relative}`);
      console.log(`${args.includes('--apply') ? 'Applied' : 'Read-only plan'}: ${proposal.sourceFiles} source files checked, ${proposal.changes.length} writes, ${proposal.retired.length} retirements`);
    }
    else throw new Error('Usage: composition.cjs check|capture|generate [--without-plugins]|review --source PATH [--plugins key,key|none]|sync --source PATH [--apply]');
    console.log(`PASS: native plugin ${command}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { panelRoot, lockPath, reviewed, hash, inside, list, rootsFor, readLock, verify, generate, capture, review, sync };
