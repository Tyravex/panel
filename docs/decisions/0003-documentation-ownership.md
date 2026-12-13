# Documentation ownership

Status: agreed repository organization, documented on 2026-12-13.

## Context and decision

Operator/user guides are maintained in the separate English documentation
repository. Topic folders are directly at its root, without a language or site
wrapper. VitePress configuration is an implementation detail in `.vitepress`.

The panel retains code-local architecture, testing instructions, decisions and
historical validation records. Former handbook locations contain forwarding notes.
Plugin and Egg implementation documentation remains with its owning package when
it describes that package's source, schema or release tooling.

## Consequences

- A behavior change updates the central guide and any affected code-local rule.
- Public procedural text is not maintained independently in two repositories.
- Historical records retain their dates/outcomes and explicitly state their scope.
- Moving a document requires fixing relative links and references from indexes.
- Tests/builds validate documentation; publication remains a separate action.

See the [panel index](../README.md), [testing guide](../testing/README.md) and
[central documentation](https://github.com/Tyravex/docs).
