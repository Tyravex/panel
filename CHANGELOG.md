# Changelog

All notable changes to Tyravex will be documented in this file.

This project intends to follow the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format and use semantic versioning for stable releases where appropriate.

## [Unreleased]

### Preparing stable 1.0.0

- Add confirmed email changes, scoped and expiring account API keys, account SSH
  keys for SFTP, and account activity and session controls.
- Add the optional, reviewed Discord Notifications native plugin with its own
  translations, encrypted webhook destinations, templates and delivery history.
- Compact desktop layouts and shared controls while preserving mobile touch
  targets. Add the collapsible icon sidebar, route-aware submenu expansion and
  account navigation pinned at the bottom.
- Recognize account credentials in selective/full reset, preserve credentials
  with retained accounts and invalidate pending email confirmations.
- Record [1.0.0 acceptance gates](docs/releases/v1.0.0-readiness.md) and
  [draft release notes](docs/releases/v1.0.0.md). This entry does not announce a
  stable release or certify an existing deployment.

### Release preparation

- Preserve the historical `v1.0.0-rc.1` preparation record. No stable release is declared.
- Recognize clean RC build identities separately from stable and development.
- Keep RC tags out of stable update recommendations and allow the later stable
  version to supersede its release candidate.
- Record candidate source revisions, validated scope, known limitations and
  publication/stable-release gates in the [RC preparation notes](docs/releases/v1.0.0-rc.1.md).

### Included development work

- Canonical services, granular collaborator permissions and separate Go agent.
- Supported service installation, files, console, runtime controls, schedules,
  backups, Minecraft tools and network/domain administration.
- Reviewed plugin composition, Eggs, artwork, personalization and account/system settings.
- First-run setup, guarded reset/recovery and English documentation.
- Correct CI pnpm version selection, isolated test JWT secrets and PostgreSQL
  backup client selection for explicit local database containers.

Publication date, final source revisions and release links will be recorded only
after the candidate is accepted and actually published.
