# Security checklist

The platform checked against the [OWASP Top 10:2025](https://owasp.org/Top10/2025/) (T23, #34), on 2026-12-26. This is a checklist review of the code, not a full audit or a penetration test. How personal data is handled is in [privacy.md](./privacy.md).

| Category | What protects us | Found and fixed in this review |
|---|---|---|
| **A01 Broken access control** | Everything under `/admin` and `/reports` is guarded in one place, and the role is read from the database on every request. Donations have random references. A test checks every endpoint in the contract. | Exports were not logged. Now they are, with the staff user's id. |
| **A02 Security misconfiguration** | Errors never show internals. Production refuses the stub payment provider and plain-HTTP links. | Production now refuses the published `JWT_SECRET`, non-secure cookies and a missing `TRUST_PROXY`. The API sends security headers. Docker Compose opens the database and API ports only to the local machine, and the API container no longer runs as root. |
| **A03 Software supply chain** | Lock files, `npm ci` in CI, few dependencies. | Four high advisories in Prisma's own tooling, fixed by pinning patched versions of `effect` and `mysql2`. `npm audit` reports 0 in every package. CI jobs can only read the repository. |
| **A04 Cryptographic failures** | argon2id password hashes, 256-bit cancel tokens stored only as hashes, `Secure` session cookies. No card data. | Nothing found in the code. HTTPS depends on the host, see below. |
| **A05 Injection** | Parameterised queries only, strict input validation, React escaping, escaped e-mails, no formulas in CSV files. | Wildcards were accepted in the staff e-mail lookup, see A07. |
| **A06 Insecure design** | Only a transaction fetched from Viva can mark a donation paid. Repeated events are harmless. | Nothing limited `POST /donations`. Now it allows 60 per IP address in 15 minutes. The newsletter list held people who never paid, so anybody could add a stranger's address. Now it needs a payment. |
| **A07 Authentication failures** | The same answer for every failed login, limits per e-mail and per IP address, 8-hour sessions, accounts can be turned off at once. | `m_nager@…` also found `manager@…`, which got around the limit per e-mail. The only way to create staff was the seed script, with a public password. `npm run staff` now creates accounts with random passwords, and seeding again no longer resets passwords. |
| **A08 Software or data integrity failures** | Webhooks are checked with Viva before anything changes. All changes go through pull requests with CI. | Nothing found. |
| **A09 Logging and alerting failures** | Payment problems are logged by reference, without names or e-mails. | Refused and blocked logins are now logged with the IP address. Nobody is alerted automatically. |
| **A10 Mishandling of exceptional conditions** | An unclear payment stays `PENDING` until Viva settles it. Content is saved completely or not at all. | Nothing found. |

**Secrets:** the full git history (73 commits on 2026-12-26) was searched for keys, tokens and passwords. It contains only placeholders, test values and the local development defaults.

## Before the site is public

These depend on the host, so they belong to the deployment (T25, #36):

- [ ] HTTPS on every page, with HTTP redirected and an HSTS header.
- [ ] `NODE_ENV=production`, with its own `JWT_SECRET` and database password.
- [ ] `TRUST_PROXY` equal to the real number of proxies. If it is too low, all donors share one limit. If it is too high, the limits can be avoided.
- [ ] Staff accounts made with `npm run staff`. If demo data is seeded, set `SEED_STAFF_PASSWORD` first.
- [ ] These headers on the pages of both apps: `Content-Security-Policy` with `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- [ ] Logs and backups kept for 30 days.

## Accepted for now

- **No second login step.** The Figma design shows one, but the accounts are few, their passwords are random and guessing is limited. Add it before many people have manager access.
- **Limits are kept in memory.** They start again when the API restarts, and they need a shared store if there is ever more than one API container.
- **A copied session cookie works for up to 8 hours after logging out.** Turning the account off stops it at once.

## Still to do

- Privacy notice for donors, linked from the donation form (#68).
- A way for managers to record that somebody unsubscribed, without SQL (#69).
- Automatic clean-up under the retention rules (#70).
