# Registration security contract

The 13 pending cases were replaced with executable integration tests in `apps/backend/src/modules/auth/test/registration-settings.security-contract.database.spec.ts`. The fixture/application lifecycle is isolated in `test/helpers/registration-security.harness.ts`.

The suite uses real Nest controllers and services, cookie-based login, JWT/session validation, permission guards, registration rate limiting, PostgreSQL persistence, password hashing, default-role assignment and audit writes. No business service, authentication guard or persistence implementation is mocked.

| Scenario                        | Verified behavior                                                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Missing setting                 | Public registration defaults to disabled without creating a setting on read.                                     |
| Registration disabled           | Anonymous signup is rejected and no account is created.                                                          |
| Registration enabled            | A real account is persisted with a password hash and the configured unprivileged default role.                   |
| Client override attempts        | Submitted enable/admin/role fields cannot bypass the stored setting or grant privileges.                         |
| Public setting read             | Only the enabled boolean is exposed; no cookies or private settings are returned.                                |
| Anonymous setting write         | Missing and forged authentication are rejected without persistence or audit changes.                             |
| Authenticated reader            | A valid logged-in account without user:manage cannot change the setting.                                         |
| Authorized administrator        | A real administrator session can enable and disable registration.                                                |
| Invalid writes                  | Non-boolean values and unknown fields are rejected without side effects.                                         |
| Application restart             | A new Nest application and new Prisma connection retain the setting; existing valid login cookies still work.    |
| Audit integration               | Actual changes record the authenticated actor and before/after values; identical writes do not duplicate events. |
| Administrative account creation | An administrator can create a correctly hashed account while public signup remains disabled.                     |
| Setting read failure            | A real unavailable-table error rejects signup without creating an account; the table is restored in finally.     |

## Run

With explicit permission to run disposable database tests:

```sh
pnpm --filter backend run test:database:temporary
```

The runner creates PostgreSQL and Redis on allocated loopback ports, applies migrations only to the test database, runs the configured integration/E2E suites, and removes both owned containers. It does not load or use the application database/Redis configuration. The active runner passes the allocated PostgreSQL port to the database guard; standalone tests retain the fixed-port policy. Ownership labels are checked before cleanup, including failure paths.

The security contract is intentionally excluded from the ordinary unit-test command. Direct execution requires both an isolated TEST_DATABASE_URL/DATABASE_URL and the runner's disposable Redis environment marker; missing prerequisites fail instead of silently skipping the cases. The existing inspection-oriented `test:database` command also supplies disposable Redis, while retaining its PostgreSQL inspection behavior.

The harness uses generated account/role prefixes, restores the prior registration/default-role settings, removes its fixtures, and restores test JWT environment values. No files containing panel secrets are modified. The failure-injection test changes a table name only inside the isolated test database and restores it before cleanup.

## Historical validation

The following results were recorded during the original implementation. They are
preserved as historical evidence, not the result of a new run on this checkout.

The contract's **13/13 cases passed**. The complete PostgreSQL/Redis run passed **15 suites / 56 tests**, and both containers were removed. Backend TypeScript compilation passed. No TODO test declarations remain in the application/shared-package sources.
