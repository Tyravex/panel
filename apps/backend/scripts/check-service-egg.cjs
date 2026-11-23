// Validate an external Egg through the real Panel adapter without network, database or Docker access.
require('tsx/cjs');
const { readFileSync, statSync } = require('node:fs');
const { resolve } = require('node:path');
const { adaptRepositoryEgg } = require('../src/modules/eggs/catalog/egg-repository.adapter.ts');
const { buildInstallCatalog, resolveEggSelection, resolveEggVariables } = require('../src/modules/eggs/catalog/egg-catalog-options.ts');
const { isServiceInstallPayloadV2 } = require('../src/modules/nodes/protocol/service-install-v2.ts');

try {
  if (process.argv.length < 3 || process.argv.length > 4) throw new Error('Usage: node scripts/check-service-egg.cjs <external-egg.json> [profile-id]');
  const selection = { profileId: process.argv[3] };
  const file = resolve(process.argv[2]);
  if (statSync(file).size > 1024 * 1024) throw new Error('Egg exceeds the allowed size');
  const manifest = adaptRepositoryEgg(JSON.parse(readFileSync(file, 'utf8')));
  const catalog = buildInstallCatalog(manifest, selection);
  if (!catalog) throw new Error('This Egg has no supported installation catalog');
  const runtime = resolveEggSelection(manifest, selection);
  // Synthetic identities validate the descriptor; they never target a real service or repository.
  const payload = {
    formatVersion: 2, serviceId: 'check-service', jobId: 'check-job', nodeId: 'check-node',
    egg: { id: 'check-egg', key: manifest.id, version: manifest.version }, runtime: { image: runtime.image },
    catalog, resources: manifest.resources, diskPolicy: 'MONITORED_STOP',
    project: { repositoryUrl: 'https://github.com/example/project.git', reference: 'main', commit: 'a'.repeat(40), subdirectory: '.' },
    variables: resolveEggVariables(manifest, selection.profileId).map(({ name, required }) => ({ key: name, required })),
  };
  if (!isServiceInstallPayloadV2(payload)) throw new Error('Egg cannot produce a valid installation v2 descriptor');
  console.log(JSON.stringify({ valid: true, validationOnly: true, egg: manifest.id, version: manifest.version,
    category: manifest.category, contractVersion: 2, runtimeImage: runtime.image, startup: runtime.startup,
    requiredVariables: resolveEggVariables(manifest, selection.profileId).filter((entry) => entry.required).map((entry) => entry.name),
    requiredAgentCapabilities: ['service.install.v2', 'service.environment.secure.v1', 'service.disk-monitor.v1', ...(catalog.install.packageManager === 'pnpm' ? ['service.package-manager.pnpm.v1'] : [])] }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Egg validation failed');
  process.exitCode = 1;
}
