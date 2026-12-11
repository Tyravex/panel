# Plugin presentation and discovery

## Installed plugins and Marketplace

The administrator's Plugins page is the inventory of actual plugin records.
Its category counts, status totals and filters use the same installed dataset.
Bundling native source into the panel does not register an installation.

Marketplace is the discovery and installation surface. Language and theme
packages use their package installer. Reviewed native integrations use the
compiled native registry and its explicit lifecycle API; a catalog entry cannot
load arbitrary backend code or execute SQL.

A source release, the version compiled into the panel and the version installed
in its database are separate facts. Publishing a native plugin does not update
an existing backend. The backend must include the reviewed integration before
the administrator can install or upgrade it. Installation remains an explicit
operation with confirmation, permissions and audited migrations.

## Names and descriptions

Plugin IDs remain stable technical identifiers for permissions, lifecycle
requests and confirmation fields. Human-facing headings and list entries use
localized presentation metadata, including a name and a description.

Each plugin owns its manifest, English `name` and `description`, localized
`presentation.locales`, and feature translation files. The panel and shared
types contain no catalog of plugin display text. Shared code only validates
the format and resolves supplied metadata. Regional language codes fall back
to their base language, then English.

Native plugin manifests live beside the plugin's backend and frontend modules
and are included in its reviewed source package. Both copies and the package
manifest are checked for consistency. The host registry references those
manifests; it does not invent names or execute code from remote manifests.

Language and theme packages provide metadata from their installed manifest.
Legacy packages remain compatible: their own English display fields or language
name can be used, with validated official catalog metadata available only for
the exact installed version. A missing catalog is not fetched by the installed
inventory request. Missing names fall back to the technical ID.

Presentation metadata is text content. It does not declare capabilities,
installation status, trusted source, effective permissions or executable code.
Updating a display name does not require changing plugin IDs or database rows.
Published package archives and checksum references remain immutable.

Plugin feature translations use their own namespace. A language pack is the
explicit exception: its purpose is to supply translations for the panel's core
namespace. Manifest display translations remain metadata of that language pack,
separate from the core strings it translates.

## Native lifecycle

Enable and disable use the existing guarded plugin lifecycle. Native removal
uses the native uninstaller, rather than deleting the record through the
language/theme package path. The plugin must first be disabled. Plugin data is
preserved by default; deleting its schema requires an explicit additional
choice and confirmation.

Plugin-specific configuration belongs in its details view. Marketplace previews
must be clearly distinguished from real account data and must not install a
plugin as a side effect of viewing it.

Reviewed native manifests can explicitly retain earlier compatible installed
versions. This allows a metadata-only release to preserve existing access
without changing the stored registration. Unknown or newer versions are not
accepted automatically, and catalog claims cannot extend this compatibility.
