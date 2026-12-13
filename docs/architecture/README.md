# Tyravex architecture

Tyravex is a **modular monolith** in the Panel repository plus a **separate Go Node Agent**.

```text
Browser -> React/Vite -> NestJS API -> PostgreSQL/Prisma
                              |
                         Redis / durable operations
                              |
                    authenticated WebSocket
                              |
                      Go Node Agent -> Docker
```

**Implemented foundations:** authenticated node transport, service drafts, granular ownership/membership, supported installation and process controls, files/console, schedules, Minecraft tools, reviewed plugin composition, setup and guarded recovery.

**Capability boundary:** installation and commands require a compatible agent/helper, enabled supported Egg, appropriate network/resources and database schema. Unsupported adapters and unknown operation outcomes remain blocked. A protocol name or interface card does not prove a feature is usable on every node.

## Architecture documents

- [Repository structure](repository-structure.md)
- [Frontend](frontend.md)
- [Backend](backend.md)
- [Go Agent](agent.md)
- [Module rules — mandatory](module-rules.md)
- [Migration plan](migration.md)
- [Account module boundaries](account-module-structure.md)
- [Workspace module boundaries](workspace-module-structure.md)
- [Architectural decisions](../decisions/README.md)
- [Testing](../testing/README.md)

## Design principles

1. One clear owner per domain; avoid duplicate APIs, services and queues.
2. Preserve behavior and security boundaries during refactors.
3. Treat `Service` as the target hosting abstraction; migrate legacy `Server` carefully.
4. Backend authorizes and schedules; Agent executes allowlisted infrastructure commands.
5. Keep agent and panel as separate release/deployment units.
6. Prefer small, tested migrations over sweeping directory reorganizations.
