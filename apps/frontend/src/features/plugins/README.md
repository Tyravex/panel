# Plugin administration ownership

The panel owns generic marketplace discovery, lifecycle, package inspection,
catalog updates and batch coordination. Plugin-specific presentation, business
code and translations are authored in `tyravex-plugins` and enter a panel build
through the reviewed composition, not by editing source mirrors.

`batch/{api,components,model,test}` owns serial multi-plugin preparation and
execution. Closing preparation cancels reads. A sent mutation is never assumed
cancelled or replayed after a timeout; unknown results require inventory
reconciliation. Authorization loss stops subsequent operations. Catalog queries
include account and session identity, and incompatible/type-mismatched candidates
cannot be selected for an update.

`api/requestTimeouts.ts` bounds inventory reads and lifecycle mutation waits.
Timeouts are not evidence that a remote mutation was rolled back. Lifecycle APIs
retain server-side authorization and version/hash checks.

The generic [SDK](sdk/README.md) exposes the reviewed extension points. Public
request/response contracts belong in `packages/types`; view state stays here.
