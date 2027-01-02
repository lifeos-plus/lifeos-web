# Security Policy

## Scope

This repository ships the LifeOS Web UI: a Vite/React workspace, the npm lockfile, frontend validation scripts, and dependency audit workflows. It does not publish to PyPI and does not hold backend credentials.

## Security-Relevant Areas

- npm dependency lockfile, audit, and dependency-review flows
- Content-Security-Policy configuration in `vite.config.ts`
- the pinned OpenAPI contract consumed from `lifeos-cli` releases, verified against the committed SHA-256 pin in `scripts/pinned-schema.sha256`
- `.env.example` and repository examples that must not expose secrets

## Reporting a Vulnerability

Please avoid posting secrets, tokens, or sensitive environment details in public issues.

Preferred disclosure order:

1. Use GitHub private vulnerability reporting if it is enabled for this repository.
2. If private reporting is unavailable, contact the repository maintainer directly through GitHub before opening a public issue.
3. Use a normal public issue only for low-risk hardening ideas that do not expose private data.

## Local LifeOS Data

Local LifeOS instances hold private data. Never publish screenshots, logs, database dumps, or real records from them in the repository, tests, issues, or pull requests.

Use synthetic fixtures in tests and crop or mask UI evidence. Never include internal hostnames, private IPs, or personal data.

## Dependency Policy

Routine dependency updates are intentionally limited to weekly minor updates; patch updates are excluded from routine PRs. Security updates remain eligible independently.

PR and `main` validation rejects moderate-or-higher runtime `npm audit` findings and high/critical findings in the full dependency tree. The weekly frontend audit may prepare a non-force lockfile fix, but it still fails those gates when findings remain after that attempt. The audit workflow never uses `npm audit fix --force`.

`@tailwindcss/typography` temporarily overrides its pinned `postcss-selector-parser` with the patched 7.x line (`^7.2.1`) to address GHSA-rj75-hqrm-r3gf and the additional CPU-exhaustion fixes published through 7.1.8. The range keeps future parser security patches reachable while the lockfile remains the deterministic resolution. The override is scoped to that parent package and should be removed once a release of `@tailwindcss/typography` depends on a patched parser version directly.

`scripts/check-overrides.mjs` guards this arrangement as part of `scripts/validate.sh`: validation fails if the locked parser drops below the patched line, if the override disappears while the parent still pins a vulnerable parser, or if the override lingers after the parent starts depending on a patched parser directly.

## Supported Branches

Security fixes should land on the active `main` branch first.
