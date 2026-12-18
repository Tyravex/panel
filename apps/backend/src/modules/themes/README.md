# Theme boundaries

Themes accept validated color tokens and a bounded radius, not arbitrary CSS or executable templates. Built-in and plugin theme tokens remain immutable; custom palettes use the existing version check. Administration requires the corresponding settings read/manage permission. Personal selection requires authentication and an enabled, selectable theme.

All theme mutations also use `CookieMutationOriginGuard` from `infrastructure/http`. CORS alone does not stop a browser form hosted on an untrusted sibling subdomain from issuing a cookie-authenticated POST. The guard checks the exact `CORS_ORIGIN` allowlist, or browser-controlled same-origin Fetch Metadata when Origin is absent. Cross-site, same-site and opaque origins are not interchangeable with same-origin.

Cookie-only automation must send an explicitly trusted Origin. A non-browser API client can instead use Bearer authentication without an `access_token` cookie. JWT authentication runs first; adding a dummy Bearer header never bypasses the cookie's source checks. Public reads do not acquire this mutation-only restriction.

Tests beside this module cover real signed JWTs, cookie precedence, sibling origins, Fetch Metadata, denied permissions and the token validators. The origin policy has separate tests in `infrastructure/http/test`.
