# Security Policy

## Supported Versions

Tyravex is preparing its first stable release. The current reviewed versions are
release candidates; no stable production release is declared by this policy.

| Version | Security Support |
|---|---|
| Development builds | Best effort |
| Release candidates | Best effort; controlled testing only |
| Stable releases | Not yet available |

After stable 1.0.0 is accepted and published, security fixes are intended for the
latest patch of the 1.0.x line. Older patches must be upgraded before reproducing
an issue. This planned policy is not a support SLA or an announcement of release.

Development builds are not recommended for production use.

## Reporting a Vulnerability

**Do not report security vulnerabilities in public GitHub issues or discussions.**

Use GitHub's private vulnerability reporting feature, if enabled for this repository:

Private vulnerability reporting was enabled and confirmed through GitHub's API
on 2026-12-16. No synthetic report was submitted as part of that verification.

1. Open the Tyravex panel repository.
2. Select the **Security** tab.
3. Choose **Report a vulnerability**.
4. Provide a clear description and reproduction steps.

If the private reporting action is unavailable, do not place exploit details in
a public issue. Maintainers must enable and test private reporting, or publish
another approved private contact, before accepting the stable release. The
[release checklist](docs/releases/v1.0.0-readiness.md) records this operator gate.

## What to Include

When possible, include:

- A description of the vulnerability
- Affected component and version or commit
- Steps to reproduce
- Potential security impact
- Suggested mitigation, if known

Avoid including real user data, live credentials, or unnecessary sensitive information.

## Responsible Disclosure

Please allow maintainers a reasonable opportunity to investigate and address reported vulnerabilities before public disclosure.

## Security Practices

Contributors should:

- Never commit secrets or production credentials.
- Validate and sanitize untrusted input.
- Enforce authentication and authorization on the backend.
- Follow least-privilege principles.
- Review dependencies and security-sensitive changes.
- Avoid exposing Docker or node-management privileges unnecessarily.

## Production Use

Release candidates and development sources are for controlled testing. Stable
acceptance requires target-host installation/upgrade checks, verified restoration,
matching agent/helpers and the supported workload matrix. A successful CI run
does not certify a particular deployment or an untested third-party Egg.
