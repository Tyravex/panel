# Tyravex

Tyravex is an open-source hosting control panel for game servers, Discord/Telegram bots and containerized applications. This checkout is a development snapshot, not an announced production-ready 1.0.0 release.

The latest reviewed candidate is `v1.0.0-rc.5`; newer commits include account
credentials, Discord notifications and compact navigation. Stable `v1.0.0`
remains subject to the [release acceptance gates](docs/releases/v1.0.0-readiness.md).
See the [draft release notes](docs/releases/v1.0.0.md) for scope and upgrade requirements.

## Repositories

- [Panel](https://github.com/Tyravex/panel): React/Vite, NestJS, Prisma/PostgreSQL and command coordination.
- [Agent](https://github.com/Tyravex/agent): separate Go node runtime and supported Docker operations.
- [Eggs](https://github.com/Tyravex/tyravex-eggs): workload definitions, profiles and packaged artwork.
- [Plugins](https://github.com/Tyravex/tyravex-plugins): language/theme packages and reviewed native integration sources.
- [Documentation](https://github.com/Tyravex/docs): canonical English documentation.

## Documentation

- [English handbook](https://github.com/Tyravex/docs/blob/main/index.md)
- [Installation](https://github.com/Tyravex/docs/blob/main/installation/index.md) · [First-run setup](https://github.com/Tyravex/docs/blob/main/installation/setup.md)
- [Administrator](https://github.com/Tyravex/docs/blob/main/administration/security.md) · [Service user](https://github.com/Tyravex/docs/blob/main/user/services.md)
- [Agent](https://github.com/Tyravex/docs/blob/main/agent/index.md) · [Developer](https://github.com/Tyravex/docs/blob/main/developers/index.md)
- [Code-local architecture and validation records](docs/README.md)

The sibling local documentation checkout is `../docs`. Contributors must also read the [module rules](docs/architecture/module-rules.md).

## Current capabilities

The code implements authenticated service ownership and granular membership, node transport, supported service installation/lifecycle operations, files, console, schedules, runtime observations, Minecraft tools, Eggs, reviewed native plugins, personalization, first-run setup and guarded recovery. Availability depends on configured database migrations, enabled definitions, permissions and matching agent/helper capabilities. Unsupported engines and uncertain operation results remain guarded.

Application and agent builds remain separate deployment units. The root Compose file provides development infrastructure; first installation prepares a separate deployment. Never use installation or reset commands as an ordinary update procedure.

## Development and security

Use the pinned pnpm manager and lockfile. See the [development guide](https://github.com/Tyravex/docs/blob/main/developers/index.md) and [technical reference](https://github.com/Tyravex/docs/blob/main/reference/index.md). Database tests use isolated resources, not the application database.

Read [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Keep real environment files, node credentials, private keys, installation codes and backups out of Git and public documentation.
