# Service library

`components/ServiceLibrary` coordinates the personal dashboard and `/services/groups`; both use the same account preferences. `model` contains pure ordering, filtering, grouping and move operations. `hooks/useServiceOrganization` handles optimistic updates, revision conflicts, rollback and one-step undo. `api` owns the authenticated transport. Shared serialized types belong to `packages/types`.

Groups, order, collapse state and filter preferences synchronize through the account API. Search is temporary; the existing favorites store retains its current local behavior. Group names are private and do not change service permissions. The status filter intentionally uses installation state: runtime status would require polling services hidden by a filter or collapsed group.

The library always receives the entire authorized service list. Category and search filters affect rendering only; materializing a new order must retain assignments from other categories. At most one page of twelve expanded cards requests metrics. Organization rows and collapsed groups request none.

Drag handles appear only in organization mode. Native card links remain unchanged. Group selectors and up/down controls provide keyboard and touch alternatives. Deleting a group moves its services to the ungrouped section and never calls a service mutation endpoint. Unit and component tests live alongside their owning model/components under `test`.
