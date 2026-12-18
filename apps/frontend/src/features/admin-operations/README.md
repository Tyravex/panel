# System operations

This feature displays permission-scoped, server-paginated task history and explicit operational actions. Global schedules, resource limits and retention policy remain in `admin-settings`.

- `api`: typed requests for task history, panel backups and mail readiness/tests.
- `model`: URL filters and the permission-to-operation mapping.
- `hooks`: isolated query caches, readiness and password-confirmed actions.
- `components`: workspace, result list, action cards and confirmation dialog.
- `test`: filtering, permission boundaries, pagination and action behavior.

Use the account/session key in query caches. History responses deliberately omit task payloads, recipient addresses, worker internals and backup paths. A queued task is not a completed task: show completion only after a worker result. SMTP connection verification does not enable sending or send a message; email delivery is a separate action.
