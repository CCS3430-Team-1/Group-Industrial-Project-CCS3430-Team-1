# WE LEAD API

Express + TypeScript API (see `docs/adr/0001-architecture-and-api-contract.md` and `openapi/openapi.yaml`).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Runs `src/index.ts` with reload. Reads `apps/api/.env` if it exists. |
| `npm run build` | `prisma generate` and `tsc` into `dist/` (not committed). |
| `npm start` | Runs the build. |
| `npm test` | Unit tests (vitest + supertest). No database needed. |
| `npm run db:schema` / `db:seed` / `db:reset` | Prisma migrations and seed data. |

Environment: `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), and optionally `PORT`,
`COOKIE_SECURE` (`false` only for plain-HTTP local testing) and `TRUST_PROXY` (number of proxies in
front of the API, e.g. `1` behind the Nginx `web` container).

## Staff login and roles (T09)

- `POST /api/v1/auth/login` checks the e-mail and password (argon2id) and sets the `wl_session`
  cookie: a signed JWT (HS256, 8 hours), `HttpOnly; Secure; SameSite=Strict; Path=/api`.
- `GET /api/v1/auth/me` returns the logged-in user. `POST /api/v1/auth/logout` clears the cookie.
- Failed logins are rate limited: 5 per e-mail and 20 per IP in 15 minutes, then `429 RATE_LIMITED`
  with `Retry-After`. Successful logins do not count. Counters are in memory (one API container).
- Wrong password, unknown e-mail and deactivated account all get the same `401`.
- Seeded accounts (local only): `manager@welead.org` and `reporter@welead.org`, password `ChangeMe123!`.

### Protecting an endpoint

Everything under `/api/v1/admin` is already `MANAGER` only, and everything under `/api/v1/reports`
is `MANAGER` or `REPORTER` (see `src/app.ts`). Mount new routers after those guards and they are
protected without extra code:

```ts
router.use("/admin", adminRoutes(service));
```

For a single route elsewhere, use `requireRole([...])` directly. It answers `401 UNAUTHORIZED` without
a valid session and `403 FORBIDDEN` for the wrong role, and sets `req.user` (`{ id, email, role }`).
The user is re-read from the database on every request, so deactivating an account takes effect
at once.

## Donations and page content (T10)

- `POST /api/v1/donations` validates the donor input (zod, mirrors `DonationCreate`), saves the donor
  (one per e-mail, case-insensitive; an unticked box never withdraws an earlier opt-in) and a
  `PENDING` donation, then asks the payment provider for a checkout URL. Provider down → `502`, the
  donation stays `PENDING`.
- `GET /api/v1/donations/{ref}/status` returns status, type and amount, no personal data.
- `GET /api/v1/content?locale=en|el` serves the why-donate text, impact numbers, IBAN and account
  holder from `content_blocks`; a block missing in Greek falls back to English.
- Payments go through `src/providers/payment-provider.ts`. Until Viva lands (T11) a development-only
  stub sends the browser to `STUB_CHECKOUT_URL?ref=<ref>` (default
  `http://localhost:5173/donation/result`); the API refuses to start with it when `NODE_ENV=production`.
- Tests check every response against `openapi/openapi.yaml`. Repository tests run on real
  PostgreSQL through PGlite (in process), so they need no Docker.
