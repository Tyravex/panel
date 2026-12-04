# Panel releases and updates

`GET /admin/panel-updates` reads the official GitHub latest stable release without blocking the administration overview. Checks are coalesced, cached for six hours and use ETag. An administrator with `settings:manage` can request a new check, at most once per minute. Failed requests retain the last known release. Drafts and prereleases are excluded.

Run `node scripts/release/build-metadata.cjs` before a release build. It records the stable tag, commit and build time once. Untagged workspaces are marked `development`; they are not described as an outdated production installation. Neither the checker nor the preparation tool modifies Git, running services or a database.

## Preparing a production update

Publish an immutable ZIP containing `release.json`, compiled backend and frontend, migrations and the files required by the deployment. Keep configuration, data, encryption keys, plugin state and logs outside the package. The package publisher must sign the exact manifest bytes with an Ed25519 release key. Provision its public key separately through a trusted channel; downloading a key from the same package does not establish trust.

Manifest:

```json
{"format":"tyravex-panel-release","formatVersion":1,"version":"1.0.0","nodeMajor":22,"databaseSchemaVersion":1,"sha256":"64 lowercase hexadecimal characters"}
```

Use the offline preparation command with a separately provisioned public key:

```powershell
node scripts/release/prepare-update.cjs --manifest release-manifest.json --signature release-manifest.sig --public-key trusted-release-key.pem --artifact panel.zip --destination D:\Tyravex\releases\1.0.0
```

The tool verifies the signature, checksum, runtime requirement and archive paths, rejects symlinks and configuration/data files, and creates a new directory exclusively. It refuses to modify the development workspace or reuse an existing release directory. A failed stage is retained for diagnosis and never activated automatically.

## Activation

Activation is intentionally performed by the deployment operator, outside the panel process. First verify database/configuration/key backups, enable maintenance and drain queued installations/software changes. Review and approve migrations separately. Switch the deployment to the prepared immutable directory/image, then verify the API, database connectivity, active plugins and agent connections. Leave service containers running unless the release explicitly requires a separate approved operation.

A failed application health check permits switching back only when the previous code supports the migrated schema. Destructive schema changes require a tested restoration plan, not an automatic database rollback. The current development workspace has no provisioned release signing key or production deployment target; its UI therefore offers release information and the update procedure, not a one-click activation button.
