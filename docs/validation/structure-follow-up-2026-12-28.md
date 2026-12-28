# Module extraction follow-up — 2026-12-28

Scope: the additional local restructuring authorized after the first structure
audit. These changes preserve existing behavior and interfaces. The first stage
and its test results remain in [the earlier report](structure-refactor-2026-12-28.md).

## Ownership changes

| Area | Result |
| --- | --- |
| Runtime file explorer | Transfer/clipboard, drag/drop, upload and move history moved to `useRuntimeFileTransfers`. The existing queue remains shared. |
| File editor | Draft/save and privacy/unsaved state moved to `editor/useFileEditorSession`; language helpers and component props live alongside it. |
| Node administration | Creation, update and deletion moved to separate operation files under `nodes/administration`. |
| Service configuration | Egg assignment and installation preparation now have separate owners under `services/configuration` and `services/installation`. |
| Egg administration | Repository operations, import and existing custom-Egg operations have separate files under `eggs/administration`. |
| Branding | Draft/conflict handling, image upload and error mapping separated from loading/save/revision orchestration. |
| Host configurator | `view.js` owns DOM presentation; `app.js` retains API calls, installation state, plan invalidation and timers. |

Nest constructor signatures, controller endpoints and frontend hook/component APIs
remain unchanged. Backend extraction passes the same Prisma instance; transaction
boundaries, lock order and audit writes remain inside each operation. No new queue,
transport or database pool was introduced. Internal editor/operation types stay
with their owning modules rather than moving to public shared contracts.

The branding session-isolation regression now waits for the pending PATCH to
start before changing the simulated account. It still verifies cancellation and
rejects publication of a late response to the new account's cache.

## Verification

| Check | Result |
| --- | --- |
| Complete frontend suite | 329 suites / 1587 tests PASS |
| Complete default backend suite | 442 suites / 3817 tests PASS |
| Focused node/service/Egg tests | 76 suites / 635 tests PASS, included in backend total |
| Final branding and dependency-boundary check | 5 suites / 47 tests PASS, after the effect dependency correction |
| Host configurator Node fixture/API tests | 49 tests PASS |
| Frontend and backend TypeScript checks | PASS |
| Frontend and backend ESLint | PASS, no remaining warnings |
| Frontend and backend production builds | PASS |
| Reviewed native plugin composition | PASS during builds |
| Extracted backend operation body comparison | 12 operations preserved after dependency substitution and formatting |
| Relative Markdown file targets | PASS |
| `git diff --check` | PASS |

Logs are local, ignored files named `local-data/structure-stage2-*.log`. Earlier
lint feedback and a test timing assumption were corrected before the final checks.
Warnings from deliberate oversized-payload, deadline and unavailable-provider
test cases are expected; they are not observations from running services.

The host configurator browser tests run in jsdom with mocked fetch responses.
The complete default backend suite does not exercise a live PostgreSQL/Redis
upgrade. Shared-contract and plugin-tooling tests passed in the previous stage;
this follow-up does not modify their implementation. Markdown validation checks
relative file targets, not public website availability or heading anchors.

## Limits

This is a structural change, not a live deployment or database migration. It
does not install plugins, change service data or reset a running service. Reviewed
plugin mirrors were preserved; no plugin business files required relocation.
Operational documentation remains in the separate English documentation repository.

Passing local checks does not replace database upgrade/recovery and end-to-end
release validation, and is not a claim that the entire panel is free of defects.
