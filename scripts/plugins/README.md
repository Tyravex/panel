# Reviewed native source composition

Native plugin business code is authored in `tyravex-plugins/integrations/<key>/panel/`.
The panel carries a reviewed copy, pinned by `plugins/native-source.lock.json`.
The only selectable imports and filesystem roots come from the local allowlist in
`composition.cjs`. Marketplace data and uploaded ZIPs cannot add executable entries.

From the panel checkout, review a repository snapshot, inspect the lock diff, then
apply it:

```powershell
node scripts/plugins/composition.cjs review --source ../tyravex-plugins
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins --apply
pnpm plugins:generate
pnpm build
```

`review` verifies the repository's declared source inventory, every checksum, the
canonical package manifest, and both matching plugin-owned manifests. It does not
execute code from the repository. API 1 and stable version syntax are required;
the runtime evaluates minimum panel version compatibility against real build metadata.

`sync` defaults to a read-only plan. Apply permits missing targets, the reviewed new
bytes, or bytes in a prior reviewed inventory/receipt. Unknown target edits, extra
files, changed repository bytes, and unsafe paths reject the complete plan before
source writes. Retired inventory files require matching reviewed hashes and full
backups under `local-data/native-plugins/retired/`; arbitrary user files are preserved
by rejecting the plan. The synchronization receipt records per-file hashes.

Optional bindings are reviewed explicitly:

```powershell
node scripts/plugins/composition.cjs review --source ../tyravex-plugins --plugins user-last-seen
# Or --plugins none for a core-only panel. Review and apply the retirement plan.
```

An ordinary build checks the lock and generated entries. It never fetches a repository,
rewrites plugin sources, runs SQL, changes Git state, starts applications, or publishes.
`capture` is a bootstrap command for the initial source migration; it is not the normal
plugin authoring workflow. Future source changes begin in the plugin repository.

`pnpm test:plugins` runs `test/*.test.cjs` and verifies review, optional bindings, guarded upgrades, conflict
preservation, retirement backups, and path/link guards. `pnpm test:pluginless` makes
an isolated source copy in `local-data/`, removes physical plugin roots, generates
empty entries, and performs actual backend/frontend production builds. Shared types
are built in that copy, dependency links remain shared, and compiler/bundler outputs
stay isolated. A compiled runtime smoke verifies optional login/user behavior and
denial of delegated workspace access when its provider is absent. This command
does not modify the working checkout's composition.

Only dependencies declared by each copied project are linked. Extraneous local
packages and stale links are ignored; missing required packages fail the build.
Workspace contracts resolve inside the isolated copy and tool caches stay local.
