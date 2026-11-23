# Service file explorer

The runtime explorer lives in `features/service-files`; legacy `servers` exports remain compatibility wrappers. It operates on the installed service filesystem, not the in-memory demo. Runtime task queuing, upload planning, table rendering and dialogs are separate modules.

## Operations

- Drag selected files/folders onto another folder or a breadcrumb to move; Ctrl/Command-drop copies. Cross-service drops, duplicate destination names and descendant/self moves are rejected.
- Select multiple rows, use context menus or Ctrl/Command+A/C/X/V, Delete and F2. The clipboard retains observed revisions. Undo/redo is limited to confirmed moves/renames and uses the same revision checks; it never pretends to restore deleted data.
- Drop files/folders from the computer or use file/folder inputs. Empty directories are supported by browser directory-entry drops. Uploads are capped at 8 MiB per file, 200 MiB and 1,000 items per batch.
- Copy and ZIP operations execute inside the Agent workspace helper with a confined `os.Root`. ZIP creation/extraction is bounded to 1,000 resulting items and 200 MiB; ZIP input may be up to 100 MiB. Extraction publishes into a new directory, rejects symlinks, traversal, encrypted entries, duplicate case-folded names and excessive implicit directories.
- Existing destinations are not automatically overwritten. Copies and archives use temporary staging paths. Transfer failures clean up staging paths during normal error returns. As with existing workspace operations, an interrupted helper has an unknown outcome; refresh/reconcile before retrying.
- Search scope, type, sort, hidden files and favorites reuse the shared explorer controls. Recursive listing is bounded to 10,000 entries. Preview reads at most the existing 8 MiB editor limit; unsupported/large files remain downloadable.

## Progress and lifecycle

File operations are serialized per explorer. Upload percentage comes from the actual HTTP transport; after the request body is sent, the widget remains pending until the Agent confirms persistence. Copy/archive operations show an indeterminate state, not simulated byte progress. Bulk operation history records each confirmed outcome. An unknown mutation outcome stops later queued work. Switching service/account or leaving the explorer stops subsequent queued tasks; a request already dispatched can finish.

Downloads use revision-pinned chunks streamed through the backend. Files above 200 MiB are handed to native browser downloads so they do not require a large JavaScript Blob; their progress appears in the browser. The existing small-file path remains a compatibility fallback for older agents.

## Contract

`service.workspace.files.v2` adds `files.copy`, `files.archive`, `files.extract`, `files.tree` and `files.readChunk`. Existing `files.rename` performs moves. Panel capability checks prevent dispatching unsupported new operations. Read operation classification is shared with lifecycle/environment reservation checks. Workspace command JSON has a scoped 12 MiB limit for base64 editor content; unrelated routes retain the normal limit.

Ownership, installation readiness, Agent session binding and mutation scheduling reservations remain enforced by the workspace broker. No migration or seed is required.

## Interrupted lifecycle operations

The owner can check and unlock an uncertain START/STOP/RESTART using `POST /services/:id/jobs/reconcile`. Agents advertise `service.lifecycle-reconcile.v1`; the fresh `runtime.command-status` probe checks active executors across current and disconnected sessions. Recovery requires one UNKNOWN lifecycle command, an unchanged node/session, and no active commands or filesystem writes. It cancels job tracking with an audit record, preserves the UNKNOWN command, and never retries or changes runtime state. INSTALL recovery is excluded.

Windows compressed-folder drags can supply empty virtual `download` placeholders. The explorer rejects such batches before uploading and recommends extracting locally or uploading the ZIP itself. Legitimate empty named files remain supported.

The npm installer uses `/app/project/.npm-cache` in the user-owned project directory on the persistent service volume, within its disk budget, rather than exhausting the 64 MiB temporary filesystem under `/tmp`.
