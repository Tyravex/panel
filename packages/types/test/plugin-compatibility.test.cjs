const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolvePluginCompatibility, isPluginCompatibility, PLUGIN_API_VERSION } = require('../dist/index.js');
const host = { pluginApiVersion: PLUGIN_API_VERSION, panelVersion: '1.2.3' };

test('plugin API versions and stable minimum panel versions are checked independently', () => {
  assert.deepEqual(resolvePluginCompatibility({ pluginApiVersion: 1, minimumPanelVersion: '1.2.3' }, host), { compatible: true, code: 'SUPPORTED' });
  assert.deepEqual(resolvePluginCompatibility({ pluginApiVersion: 1, minimumPanelVersion: '1.3.0' }, host), { compatible: false, code: 'PANEL_TOO_OLD' });
  assert.equal(resolvePluginCompatibility({ pluginApiVersion: 1, minimumPanelVersion: '0.9.9' }, host).compatible, true);
  assert.deepEqual(resolvePluginCompatibility({ pluginApiVersion: 2, minimumPanelVersion: '0.0.0' }, host), { compatible: false, code: 'API_MISMATCH' });
});

test('unversioned development builds do not pretend to satisfy a release requirement', () => {
  const development = { ...host, panelVersion: 'development' };
  assert.deepEqual(resolvePluginCompatibility({ pluginApiVersion: 1, minimumPanelVersion: '0.0.0' }, development), { compatible: true, code: 'SUPPORTED' });
  for (const value of ['development', '1.2.3-beta', 'v1.2.3', 'unknown']) {
    assert.deepEqual(resolvePluginCompatibility({ pluginApiVersion: 1, minimumPanelVersion: '1.0.0' }, { ...host, panelVersion: value }), { compatible: false, code: 'PANEL_VERSION_UNKNOWN' });
  }
});

test('legacy metadata remains usable, while malformed declarations are never treated as legacy', () => {
  assert.deepEqual(resolvePluginCompatibility(undefined, host), { compatible: true, code: 'LEGACY' });
  for (const invalid of [null, {}, [], { pluginApiVersion: 0, minimumPanelVersion: '0.0.0' }, { pluginApiVersion: '1', minimumPanelVersion: '0.0.0' }, { pluginApiVersion: 1, minimumPanelVersion: '01.0.0' }, { pluginApiVersion: 1, minimumPanelVersion: '1.0.0', code: 'main.js' }, { pluginApiVersion: 1, minimumPanelVersion: '9'.repeat(10000) }]) {
    assert.equal(isPluginCompatibility(invalid), false);
    assert.deepEqual(resolvePluginCompatibility(invalid, host), { compatible: false, code: 'INVALID' });
  }
});
