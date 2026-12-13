# Plugin ownership and reviewed composition

Status: existing implementation, documented on 2026-12-13.

## Context and decision

Plugin-specific implementation, manifests, presentation and feature translations
are authored in `tyravex-plugins`. The panel owns generic validation, lifecycle,
authentication, database boundaries and the reviewed composition mechanism.

Native integration source is reviewed and compiled with the panel. Language and
theme ZIPs carry validated data; Marketplace metadata cannot introduce arbitrary
executable imports. Presence in a build is separate from installation/activation.

## Consequences

- Plugin source synchronization is not a database migration or plugin activation.
- Source inventories/checksums and a local allowlist define accepted code roots.
  Unknown local modifications stop synchronization rather than being overwritten.
- Plugin business tables use owned schemas and explicit migration/lifecycle flows.
- Optional integrations must not break core-only builds when absent.
- Names/descriptions use plugin metadata and the English fallback; the panel does
  not maintain a second hardcoded translation catalog for plugin presentation.

See [composition commands and guards](../../scripts/plugins/README.md),
[native source lock](../../plugins/native-source.lock.json) and
[manifest validation](../../packages/types/src/plugins/native-plugin-manifest.ts).
