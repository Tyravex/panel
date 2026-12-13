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

## Record useful evidence

Report commands, selected scope, exit status, failures and relevant limitations.
Do not quote a previous validation report as a result of the current run. Keep
tokens, private URLs, populated environment files and raw database dumps out of
test reports. Run `git diff --check` after documentation/source edits.
