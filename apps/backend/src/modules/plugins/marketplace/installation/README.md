# Official catalog installation

`POST /admin/plugins/:id/catalog-install` requires `plugin:read` and `plugin:manage`.
The body pins the catalog version and SHA-256 reviewed by the administrator. The
server resolves the entry from the current official registry; client URLs,
repository selectors and actor IDs are rejected by DTO validation.

Only language/theme packages use this route. Native integrations remain composed
into the panel and use the native lifecycle installer. Community packages retain
the manual ZIP installation path.

The service checks registry compatibility, the existing plugin inventory, bounded
download policy, checksum and ZIP manifest identity/type/version. Verified bytes
then enter the existing transactional package installer. The install reservation
records official repository provenance and rejects concurrent duplicates. There
is no automatic reinstall, overwrite or enable operation for an existing plugin.

No database migration is required. Tests under `test` exercise real ZIP inspection
and HTTP authorization/input binding without using the application database.
