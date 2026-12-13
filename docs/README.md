# Panel documentation

Operator and user guides are maintained in the separate English
[Tyravex documentation repository](https://github.com/Tyravex/docs).
With sibling local checkouts, open `../docs/README.md` from the panel workspace.

## Code-local documentation

- [Architecture and module rules](architecture/README.md)
- [Architectural decisions](decisions/README.md)
- [Testing and isolated database checks](testing/README.md)
- [Historical validation records](validation/README.md)
- [Release candidate preparation](releases/v1.0.0-rc.1.md)
- [Panel update discovery and policy](../apps/backend/src/modules/panel-updates/README.md)
- [Prisma schema ownership](../apps/backend/prisma/README.md)
- [Reviewed native plugin composition](../scripts/plugins/README.md)

## Operator and user guides

- [Installation and setup](https://github.com/Tyravex/docs/blob/main/installation/index.md)
- [Requirements](https://github.com/Tyravex/docs/blob/main/installation/requirements.md)
- [Configuration](https://github.com/Tyravex/docs/blob/main/installation/configuration.md)
- [First Minecraft service](https://github.com/Tyravex/docs/blob/main/getting-started/minecraft.md)
- [First Discord bot](https://github.com/Tyravex/docs/blob/main/getting-started/discord.md)
- [First Telegram bot](https://github.com/Tyravex/docs/blob/main/getting-started/telegram.md)
- [Permissions](https://github.com/Tyravex/docs/blob/main/administration/permissions.md)
- [Troubleshooting](https://github.com/Tyravex/docs/blob/main/troubleshooting/index.md)
- [Versions and reviewed sources](https://github.com/Tyravex/docs/blob/main/versions.md)

Former handbook paths contain short forwarding notes. Do not maintain a second
independent copy of user procedures here. Historical reports retain their original
context and outcomes; they are not current-run test results. Package-specific
implementation documentation belongs in its owning Egg/plugin repository.
