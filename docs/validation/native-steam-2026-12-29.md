# Native Linux Steam recipe validation

Scope: America's Army: Proving Grounds, first entry in the sequential banner-based
catalog expansion. Existing service containers and the running panel/agent were
not replaced. No production database migration is required.

- Fixed recipe registry in shared public types, mirrored into the agent.
- Strict catalog adapter and independent agent payload/environment validation.
- The panel allocates a complete UDP port group; internal and host port numbers
  match so the server advertises its assigned ports.
- Environment values are passed as argument data without a shell. Users cannot
  override managed ports or select arbitrary Steam applications or images.
- Read-only users cannot edit the game configuration. Secrets are not returned.
- A normal stop sends SIGINT without implicit force termination; runtime data
  persists in the service volume.

The live Docker test installed App ID 203300 anonymously, loaded the actual map,
checked each published port, stopped gracefully and started the same volume
again. The first attempt exposed a missing `libGL` dependency; the native runtime
now includes `libgl1`. Final live acceptance passed in 98 seconds, measuring
1,345,427,661 incoming bytes. Total download accounting is conservative and
includes failed attempts and image pulls; the entire expansion is capped at
100,000,000,000 bytes.

No player join, public Steam discovery or external firewall test was performed.
Windows-only servers and Wine/Proton execution are excluded from this task.
All installation code and Egg definitions are Tyravex implementations; upstream
recipes are consulted only for technical server parameters.

Canonical administrator/user instructions live in the separate `docs` repository.
