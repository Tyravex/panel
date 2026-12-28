const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { reviewed, rootsFor, capture, review, verify, generate, sync, inside, hash } = require('../composition.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-composition-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const panel = path.join(root, 'panel');
  const source = path.join(root, 'repository');
  fs.mkdirSync(panel);
  for (const plugin of reviewed) {
    for (const relative of rootsFor(plugin)) {
      fs.mkdirSync(path.join(panel, relative), { recursive: true });
      fs.writeFileSync(path.join(panel, relative, 'entry.ts'), 'export const entry = true;\n');
    }
    const manifest = JSON.stringify({ id: plugin.id, version: '1.0.0', compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' } });
    for (const side of ['backend', 'frontend']) fs.writeFileSync(path.join(panel, `apps/${side}/src/plugins/${plugin.key}/plugin.manifest.json`), manifest);
  }
  capture(panel);
  generate(panel);
  for (const plugin of reviewed) for (const relative of rootsFor(plugin)) fs.cpSync(path.join(panel, relative), path.join(source, 'integrations', plugin.key, 'panel', relative), { recursive: true });
  refreshSourceMetadata(panel, source);
  return { panel, source };
}
function refreshSourceMetadata(panel, source) {
  const lock = JSON.parse(fs.readFileSync(inside(panel, 'plugins/native-source.lock.json')));
  for (const plugin of lock.plugins) {
    const root = path.join(source, 'integrations', plugin.key);
    fs.copyFileSync(path.join(root, 'panel', `apps/backend/src/plugins/${plugin.key}/plugin.manifest.json`), path.join(root, 'manifest.json'));
    const files = plugin.roots.flatMap(relative => require('../composition.cjs').list(path.join(root, 'panel'), relative)).sort().map(relative => ({ path: relative, sha256: hash(fs.readFileSync(path.join(root, 'panel', relative))) }));
    fs.writeFileSync(path.join(root, 'source-lock.json'), JSON.stringify({ schemaVersion: 1, distribution: 'native-source', pluginId: plugin.id, version: plugin.version, roots: plugin.roots, files, snapshotSha256: hash(JSON.stringify(files)) }));
  }
}
test('default composition is deterministic and checks all reviewed sources', t => {
  const { panel } = fixture(t);
  generate(panel, { check: true });
  const target = inside(panel, 'apps/backend/src/plugins/generated.ts');
  assert.match(fs.readFileSync(target, 'utf8'), /readonly BackendPluginEntry\[\]/);
  assert.doesNotMatch(fs.readFileSync(target, 'utf8'), /backendPluginModule/);
  fs.appendFileSync(inside(panel, 'apps/backend/src/plugins/support-center/entry.ts'), 'drift');
  assert.throws(() => generate(panel), /source conflict/);
});
test('sync restores missing reviewed files and writes a receipt', t => {
  const { panel, source } = fixture(t);
  const target = inside(panel, 'apps/backend/src/plugins/support-center/entry.ts');
  fs.unlinkSync(target);
  sync(panel, source);
  assert.equal(fs.existsSync(target), false);
  sync(panel, source, true);
  verify(panel);
  assert.equal(fs.existsSync(inside(panel, 'local-data/native-plugins/source-receipt.json')), true);
});
test('sync rejects local conflicts before creating any missing file', t => {
  const { panel, source } = fixture(t);
  const missing = inside(panel, 'apps/backend/src/plugins/support-center/entry.ts');
  fs.unlinkSync(missing);
  const conflict = inside(panel, 'apps/frontend/src/plugins/user-last-seen/entry.ts');
  fs.writeFileSync(conflict, 'user edit');
  assert.throws(() => sync(panel, source, true), /Local source conflict/);
  assert.equal(fs.existsSync(missing), false);
  assert.equal(fs.readFileSync(conflict, 'utf8'), 'user edit');
});
test('a separately reviewed source update replaces only previously receipted bytes', t => {
  const { panel, source } = fixture(t);
  sync(panel, source, true);
  const relative = 'apps/backend/src/plugins/support-center/entry.ts';
  const target = inside(panel, relative);
  fs.writeFileSync(path.join(source, 'integrations/support-center/panel', relative), 'export const entry = "reviewed update";\n');
  refreshSourceMetadata(panel, source);
  review(panel, source);
  sync(panel, source, true);
  assert.match(fs.readFileSync(target, 'utf8'), /reviewed update/);
  fs.appendFileSync(target, '// user edit');
  assert.throws(() => sync(panel, source, true), /Local source conflict/);
});
test('repository review checks its checksums before replacing the local lock', t => {
  const { panel, source } = fixture(t);
  const before = fs.readFileSync(inside(panel, 'plugins/native-source.lock.json'), 'utf8');
  fs.appendFileSync(path.join(source, 'integrations/support-center/panel/apps/backend/src/plugins/support-center/entry.ts'), '// modified after lock');
  assert.throws(() => review(panel, source), /Plugin source conflict/);
  assert.equal(fs.readFileSync(inside(panel, 'plugins/native-source.lock.json'), 'utf8'), before);
});
test('canonical metadata can declare any stable minimum panel version for runtime compatibility checks', t => {
  const { panel } = fixture(t);
  for (const side of ['backend', 'frontend']) {
    const target = inside(panel, `apps/${side}/src/plugins/support-center/plugin.manifest.json`);
    const manifest = JSON.parse(fs.readFileSync(target));
    manifest.compatibility.minimumPanelVersion = '2.0.0';
    fs.writeFileSync(target, JSON.stringify(manifest));
  }
  capture(panel);
  verify(panel);
});
test('bootstrap capture validates canonical metadata before replacing a prior lock', t => {
  const { panel } = fixture(t);
  const target = inside(panel, 'plugins/native-source.lock.json');
  const before = fs.readFileSync(target, 'utf8');
  const manifestPath = inside(panel, 'apps/frontend/src/plugins/support-center/plugin.manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath));
  manifest.version = '9.0.0';
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  assert.throws(() => capture(panel), /Canonical manifest mismatch/);
  assert.equal(fs.readFileSync(target, 'utf8'), before);
});
test('retired reviewed files are backed up; edited retired files reject the whole sync', t => {
  const { panel, source } = fixture(t);
  const retired = 'apps/backend/src/plugins/support-center/entry.ts';
  const target = inside(panel, retired);
  const original = fs.readFileSync(target);
  fs.unlinkSync(path.join(source, 'integrations/support-center/panel', retired));
  refreshSourceMetadata(panel, source);
  review(panel, source);
  fs.appendFileSync(target, '// user edit');
  assert.throws(() => sync(panel, source, true), /Retired local source conflict/);
  assert.match(fs.readFileSync(target, 'utf8'), /user edit/);
  fs.writeFileSync(target, original);
  sync(panel, source, true);
  assert.equal(fs.existsSync(target), false);
  assert.deepEqual(fs.readFileSync(inside(panel, `local-data/native-plugins/retired/${hash(original)}/${retired}`)), original);
});
test('sync rejects unreviewed source, extra target files, and catalog identities', t => {
  const { panel, source } = fixture(t);
  const extra = inside(panel, 'apps/frontend/src/plugins/support-center/user-file.ts');
  fs.writeFileSync(extra, 'user edit');
  assert.throws(() => sync(panel, source, true), /Unlisted local source conflict/);
  fs.unlinkSync(extra);
  fs.appendFileSync(path.join(source, 'integrations/support-center/panel/apps/backend/src/plugins/support-center/entry.ts'), 'unreviewed');
  assert.throws(() => sync(panel, source, true), /Unreviewed repository source/);
  const target = inside(panel, 'plugins/native-source.lock.json');
  const lock = JSON.parse(fs.readFileSync(target));
  lock.plugins[0].id = 'remote.unreviewed-code';
  fs.writeFileSync(target, JSON.stringify(lock));
  assert.throws(() => generate(panel), /Unreviewed or duplicate/);
});
test('empty composition needs no physical plugin files or source repository', t => {
  const { panel } = fixture(t);
  for (const plugin of reviewed) for (const relative of rootsFor(plugin)) fs.rmSync(inside(panel, relative), { recursive: true });
  generate(panel, { withoutPlugins: true });
  for (const relative of ['apps/backend/src/plugins/generated.ts', 'apps/backend/src/plugins/generated-modules.ts', 'apps/frontend/src/plugins/generated.ts']) {
    const content = fs.readFileSync(inside(panel, relative), 'utf8');
    assert.match(content, /= \[\];/);
    assert.doesNotMatch(content, /support-center|user-last-seen/);
  }
});
test('review can bind one reviewed plugin or none while refusing arbitrary code selection', t => {
  const { panel, source } = fixture(t);
  assert.throws(() => review(panel, source, ['remote-code']), /Unreviewed plugin selection/);
  review(panel, source, ['user-last-seen']);
  sync(panel, source, true);
  generate(panel);
  const content = fs.readFileSync(inside(panel, 'apps/backend/src/plugins/generated.ts'), 'utf8');
  assert.match(content, /user-last-seen/);
  assert.doesNotMatch(content, /support-center/);
  review(panel, source, []);
  sync(panel, source, true);
  generate(panel);
  assert.match(fs.readFileSync(inside(panel, 'apps/backend/src/plugins/generated.ts'), 'utf8'), /= \[\];/);
});
test('inventory traversal and symlinks are refused', t => {
  const { panel } = fixture(t);
  assert.throws(() => inside(panel, '../outside'), /Unsafe source path/);
  assert.throws(() => inside(panel, 'apps\\backend'), /Unsafe source path/);
  const link = path.join(panel, 'linked');
  fs.symlinkSync(os.tmpdir(), link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => inside(panel, 'linked/outside.ts'), /Symlink/);
});
test('successive reviews preserve pending retirement inventory until synchronization', t => {
  const { panel, source } = fixture(t);
  review(panel, source, ['user-last-seen']);
  review(panel, source, []);
  sync(panel, source, true);
  for (const plugin of reviewed) for (const relative of rootsFor(plugin)) assert.deepEqual(require('../composition.cjs').list(panel, relative), []);
});
