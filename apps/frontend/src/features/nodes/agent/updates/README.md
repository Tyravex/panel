# Node Agent update view

`AgentUpdates.tsx` composes the node-owned update screen. Network requests live in
`api/`, session-scoped drafts and actions in `hooks/`, and history/plan rendering
in `components/`. Reuse the shared dialog frame and session store.

The full view is mounted under Updates → Agents → selected node. The node's Agent
tab links to that same screen. `AgentInventory` and its inventory hook/API/row
component provide the paginated, searchable overview without loading every node's
history. Route paths are owned by `config/navigation.ts` and reused by sidebar
and notification links. It must not infer success
from an HTTP install response: that response only queues the request. The durable
operation returned by polling determines status, phase and progress. UNKNOWN stays
blocked; an unavailable worker is explained with activation instructions.

Status queries include user and session scope. Passwords and review tokens stay in
local scoped state, are cleared after approval, and are not written to storage.
PL/EN labels are part of the existing `adminNodes` translation section; German
labels remain owned by the language plugin repository.
