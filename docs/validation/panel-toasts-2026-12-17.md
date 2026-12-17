# Panel toast notifications — local validation

Validated on 17 December 2026 against the local workspace. No Docker deployment,
database, agent, running service, commit or publication was changed by this task.

## Changes

- One shared toast module under `apps/frontend/src/shared/ui/toast`, mounted within
  application providers. Status accents and surfaces use the active theme tokens.
- Bottom-right positioning with mobile gutters and safe-area offsets. The file
  transfer widget registers its bounds; notifications fit above it and below the
  navbar. Available vertical space limits the visible stack and card height.
- Status-specific expiry, overlapping hover/focus/visibility pauses, close buttons,
  reduced-motion support and no automatic focus changes.
- Stable operation IDs replace loading messages with their outcome and deduplicate
  repeated notifications. Session changes clear the displayed notifications.
- Shared clipboard handling provides an explicit retry action without displaying
  the copied address. Service notifications include a name and short identifier
  when that context is available.
- Installation requests expose errors inline and link back to the service. Cache
  refresh failure cannot turn an accepted installation request into an error toast.

## Results

| Check | Result |
| --- | --- |
| Frontend unit/component suite | PASS — 263 files, 1223 tests |
| Frontend TypeScript | PASS |
| Production frontend build | PASS |
| New toast module, provider and installation-hook test ESLint | PASS |
| Browser fixture with real compiled components | PASS — 15 checks |
| `git diff --check` | PASS |

Browser checks used a separate loopback fixture and headless Edge, with no API or
database connection. Viewports: 1440×900, 1024×768, 390×844, 320×640 and 844×390.
Checks covered expanded toast stacks with/without transfers, navbar clearance,
horizontal bounds, theme colors, deduplication, actions and reduced motion. There
were no browser runtime exceptions. Test processes were stopped afterward.

The focused lint run over all touched existing files also reports five existing
`react-hooks/set-state-in-effect` findings in user/role modules. A separate lint
run against their HEAD contents reproduced all five findings; this task did not
introduce them. They remain outside the toast change. The production build still
reports the existing bundle-size warning.

Local logs, browser geometry and screenshots are retained under the ignored
`local-data/toast-*` paths. Component tests live alongside the shared module;
installation mutation tests live under `features/services/hooks/test`.
