const assert = require('node:assert/strict');
const path = require('node:path');
async function main() {
  const root = process.argv[2];
  if (!root || !path.isAbsolute(root)) throw new Error('An isolated compiled backend path is required');
  const { backendPlugins } = require(path.join(root, 'plugins/generated.js'));
  assert.deepEqual(backendPlugins, []);
  const { PluginRuntimeService } = require(path.join(root, 'modules/plugins/sdk/plugin-runtime.service.js'));
  const prisma = new Proxy({}, { get() { throw new Error('Empty composition must not query plugin storage'); } });
  const runtime = new PluginRuntimeService(prisma);
  await runtime.loginSuccess(1, new Date());
  assert.deepEqual(await runtime.userDetail(1, []), {});
  assert.equal(await runtime.usersPage({ query: {}, permissions: [], page: 1, limit: 10, search: '', loadUsers: async () => { throw new Error('Pluginless runtime must leave core pagination to the host'); } }), null);
  await assert.rejects(runtime.usersPage({ query: { absentPluginFilter: 'x' }, permissions: [], page: 1, limit: 10, search: '' }), /UNSUPPORTED_USER_QUERY/);
  assert.equal(runtime.restoreWorkspace({ access: 'owner', payload: '{}' }), undefined);
  assert.throws(() => runtime.restoreWorkspace({ extension: JSON.stringify({ providerId: 'absent.plugin', ownerId: 1, data: {} }) }), /PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE/);
  assert.throws(() => runtime.workspaceProjection({ providerId: 'absent.plugin', data: {} }), /PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE/);
  console.log('PASS: pluginless compiled runtime leaves login/user enrichment optional and rejects missing delegated authorization providers');
}
main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
