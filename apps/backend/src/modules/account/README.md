# Account capabilities

## Ownership

- `credentials`: scoped API keys and public SSH keys. `CredentialCoreModule` owns credential lookup and is deliberately independent of authentication controllers. Auth and SFTP can import it without a module cycle.
- `client-api`: bearer-key API under `/client/v1/services`. JWT cookies do not authorize these routes. API keys do not authorize session, administration, account or unrestricted file endpoints.
- `activity`: paginated account audit projection. The authenticated actor is fixed by the controller; only known account event types and selected device fields are returned.
- `auth/security/email-change`: password/2FA confirmation, durable mail delivery and single-use email confirmation. It belongs to authentication rather than the client API.

Wire contracts live in `packages/types/src/account/credentials.types.ts`. Runtime validation, Prisma access and HTTP guards stay in their owning backend modules. Frontend components live under `features/profile/{activity,credentials,security}`.

## Migration and unavailable features

`20261215010000_account_credentials` adds `AccountEmailChange`, `AccountApiKey` and `AccountSshKey`. It does not rewrite existing users or services. Credential lists and mail status report unavailable storage before this migration; no fallback grants access. Apply the migration through the normal approved deployment procedure. Schema generation alone does not apply it.

## Email changes

1. Require an authenticated active account, current password and an existing enabled second factor or unused recovery code.
2. Require enabled/configured SMTP and a valid public panel URL. A pending request does not alter the current address.
3. Store a 30-minute hashed confirmation token bound to the current address and password hash. The raw token exists only in the encrypted durable mail task. Send confirmation to the new address and a security notice to the old one.
4. Require an explicit POST from the confirmation page; opening a mail link alone does not confirm it.
5. Lock and recheck the account and request. Confirmation is single-use, cancels remaining requests, verifies the new address and revokes sessions, authentication challenges and API keys. Changed passwords and cancelled or expired requests invalidate their links.

Mail readiness does not claim that a real message was delivered. Test delivery and configure the public URL in system settings before production use.

## API keys

Keys contain a random UUID plus 256 random bits; only SHA-256 hashes are stored. The creation response is uncached and shown once. Creation and revocation require current password/2FA. Limits: 20 active keys per account, 1–50 explicitly selected services, expiry between one minute and one year. Keys do not gain access to future services.

Available scopes are `services:read`, `resources:read`, `power:start`, `power:stop` and `power:restart`. They intersect with the account's current service permissions on every request. Losing membership or account activation revokes effective access. IP and per-key rate limits apply. Power actions use the existing audited job coordinator; no shell, arbitrary command or kill capability is exposed.

```text
GET  /client/v1/services
GET  /client/v1/services/:id
GET  /client/v1/services/:id/resources
POST /client/v1/services/:id/power   {"action":"start|stop|restart"}
Authorization: Bearer <created-token>
```

## SSH keys and SFTP

Register only an OpenSSH Ed25519 or RSA public key (RSA minimum 2048 bits). Private keys, authorized_keys options, multiple keys and malformed wire encodings are rejected. Revoking a key requires password/2FA. The public key's fingerprint is displayed to identify it.

The matching agent source supports public-key authentication; an older running agent must be upgraded separately. Use the existing service SFTP credential's UUID as the SSH username, with the corresponding account private key. The account key does not create an allocation: the service credential's expiry, service permissions, writable/secret policy, quota and session limits still apply. The agent completes SSH signature verification before requesting a panel grant; unsigned key probes cannot obtain access. Active sessions renew authorization, so revocation is enforced within the existing renewal window.

## Verification

Tests are under each module's `test` directory. `account-credentials.database.spec.ts` uses the guarded temporary PostgreSQL/Redis runner, checks single-use confirmation under concurrency, invalidation, ownership, stored hashes, current membership and SFTP grants. It uses fake mail transport and no customer secrets. Agent SSH tests use signed loopback handshakes and separate test backends.

## Optional Discord integration

Account linking, channel preferences and notifications should be a separate plugin with its own translations, permission checks and migrations. If a Gateway bot is required, run it as an optional Egg/service on an agent, with a resource limit and scoped API key; do not start a Discord client per panel user in the web backend. Use one managed integration, a durable queue, bounded concurrency and Discord rate limits. Account linking should use OAuth2 consent rather than ask users to paste personal account tokens.
