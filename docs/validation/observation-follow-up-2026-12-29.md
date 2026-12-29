# Observation follow-up - 2026-12-29

## Published source and CI

Commit `236115eca4b576a8a82a3812adf910f00095f931` is on `origin/main`.
[CI run 52372049102](https://github.com/Tyravex/panel/actions/runs/52372049102)
passed all six jobs: repository structure, backend, frontend, disposable database
upgrades/constraints, first installation and dependency security.

## Completed older observation

The independent observation of development build `0cb97d4` completed at
`2026-12-29T03:52:06Z`, after 86407 seconds, with 1281 samples and zero failures.
Its runner removed only its owned deployment resources. This result is limited
to that earlier build and the panel/PostgreSQL/Redis scope.

## Candidate observation remains running

At `2026-12-29T05:17:14Z`, the ownership-fix candidate had 524 samples and two
isolated failures, with no consecutive failure remaining. Both following samples
passed. The failure samples were recorded at `02:39:50Z` and `04:45:29Z`.
The candidate runner and all its containers remain active; they were not restarted.

The two failures must remain in the result. The strict observer will not classify
this run as a clean pass even if all later samples succeed. The historical samples
do not include individual failure-stage details, so the precise cause of those
two samples cannot be established retrospectively from their counters alone.

## Reproduced heartbeat instrumentation race

The original canary overwrote its live heartbeat file by truncation. A read-only
diagnostic against that running canary returned five empty values in 5000 reads.
Agent logs show uninterrupted successful WebSocket heartbeats around both failed
samples. This reproduces a possible instrumentation cause; it does not prove that
both historical failures had that cause.

Future canary runs now publish timestamps by renaming a complete temporary file
within the same volume. A separate limited container, using the exact new canary
command, completed 10000 concurrent reads over 23 observed timestamp changes:
zero empty and zero malformed values. It used no application database or secrets
and was removed after the test. The regression test requires explicit Docker
opt-in and checks the parent fixture's ownership label before creating resources.

The running observation retains its original process, command, report and failure
counters. No existing Agent, panel deployment or service was upgraded. A subsequent
clean observation of the corrected test fixture is still needed before treating
this candidate's long-run acceptance as passed. No stable release tag was created.

Evidence remains in ignored local files:

- `local-data/release-soak-tyravex-setup-test-d45885432e23/status.json`
- `local-data/tyravex-agent-test-e0daf5933921/observation/status.json`
- `local-data/tyravex-agent-test-e0daf5933921/observation/samples.jsonl`
- `local-data/canary-atomic-heartbeat-20261229.log`
