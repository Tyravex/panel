# Panel testing

Run commands from the panel repository root with its pinned pnpm manager and
lockfile. This document describes the current scripts, not a record that every
test has passed on this checkout. See [validation records](../validation/README.md)
for historical results and the [CI workflow](../../.github/workflows/ci.yml) for
the automated sequence.

## Prepare generated contracts

```sh
pnpm install --frozen-lockfile
pnpm plugins:check
pnpm --filter backend prisma:validate
pnpm --filter backend prisma:generate
pnpm --filter @shared/types build
```

Prisma validation/generation needs valid configuration but does not apply database
migrations. CI uses an inert PostgreSQL URL for these steps. Do not substitute
`prisma:migrate`, `db push` or a seed command when only validating/generating.
`plugins:check` verifies the reviewed composition; it does not fetch plugin code.

## Checks without a live database

| Scope | Command | Notes |
| --- | --- | --- |
| Shared contracts | `pnpm --filter @shared/types test` | Build current contracts first |
| Backend units | `pnpm --filter backend exec jest --runInBand` | Default Jest configuration excludes integration, database and e2e suffixes |
| Frontend | `pnpm --filter frontend test` | Vitest run, not watch mode |
| Native composition | `pnpm test:plugins` | Source review/synchronization and conflict guards |
| Installation planning | `pnpm test:installation` | The package script selects installation planning/file-protection tests |
| Backend compilation | `pnpm --filter backend build` | Uses current generated Prisma/client contracts |
| Frontend production build | `pnpm --filter frontend build` | Checks composition and builds the application |
| Core-only plugin boundary | `pnpm test:pluginless` | Actual builds in an isolated source copy; read its filesystem requirements |

`pnpm test` combines composition, shared types, backend unit tests and frontend
tests. It is not the full database or installation smoke test suite. `pnpm build`
also creates build metadata; it is not a read-only source inspection.

For focused backend verification, use a real existing test path:

```sh
pnpm --filter backend exec jest --runInBand --runTestsByPath src/modules/services/workspace/test/console-input.spec.ts
```

## Disposable PostgreSQL and Redis

After explicit approval to create test infrastructure and apply test migrations:

```sh
pnpm --filter backend test:database:temporary
```

The runner builds shared contracts, generates Prisma, creates run-specific
PostgreSQL and Redis containers and passes their URLs to child processes. It
applies the migration chain only to that database and runs `jest.database.config.cjs`.
Cleanup is scoped to the runner-owned resources. Docker must be available.

Use the temporary runner for ordinary integration verification. The separate
`test:database` command reads environment files, requires the guarded fixed local
test identity and starts `docker-compose.test.yml`; it also migrates that target.
Do not treat the two commands as interchangeable or point either at application data.

See [registration security contracts](registration-security-contracts.md).

## Performance and installation smoke tests

`pnpm --filter backend test:performance:temporary` starts isolated infrastructure,
a loopback API and load generation. It is a separately approved workload, not
part of the lightweight unit checks. Review its duration and cleanup before use.

The installation CI job builds Docker images and explicitly enables the setup
smoke test. The configurator, Compose, restore and recovery tests have their own
scripts and activation guards. Read those guards before running a wildcard over
test directories; some suites deliberately create processes and containers.

## Bounded isolated observation

After building the installation-test images, the setup smoke test can retain only
its own fresh stack for a bounded observation. It first verifies setup/login,
restart persistence and backup restoration into a second empty database. It does
not observe or update an existing deployment.

```powershell
$env:TYRAVEX_TEST_SETUP_ACTIVE = '1'
$env:TYRAVEX_TEST_SETUP_SOAK_SECONDS = '86400'
node scripts/installation/test/setup-smoke.cjs
```

The opt-in accepts 60–172800 seconds; omitting it keeps the ordinary smoke test.
`soak-observer.cjs` uses elapsed monotonic time and cannot report completion early.
Every minute it checks PostgreSQL/Redis/API health, authenticated service/history
reads, unchanged build identity, container restarts and memory usage. A transient
failure remains a failed acceptance result even if the next probe succeeds; three
consecutive failures stop the run and enter cleanup.

The fixture refreshes its test session up front and renews an expired access
cookie through the normal refresh endpoint. Only an authenticated GET is retried
once; writes are never replayed, and failed renewal fails the observation.

The log prints a unique `local-data/release-soak-tyravex-setup-test-*` directory.
Its `status.json` and `samples.jsonl` contain no credentials. To cancel gracefully,
create an empty file named `stop` in that run's report directory. At the next
sampling boundary the state becomes `CANCELLED` and the outer smoke-test runner
removes only its own containers, volumes and configuration. Closing Docker or
forcibly killing the process can interrupt cleanup; never clean up unrelated
Compose projects. Keep Docker and the test host running until completion.

This is a low-traffic panel/database observation, not a loaded games/bots/agent
soak or production Linux acceptance. Memory series require review rather than
being treated as proof that no leak exists. Generate build identity before
building local test images; stale committed metadata is not evidence of the
source being tested. A dirty working tree remains a development build.

## Record useful evidence

Report commands, selected scope, exit status, failures and relevant limitations.
Do not quote a previous validation report as a result of the current run. Keep
tokens, private URLs, populated environment files and raw database dumps out of
test reports. Run `git diff --check` after documentation/source edits.
