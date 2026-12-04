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
front of the API, e.g. `1` behind the Nginx `web` container). Payment settings are under
[Payments](#payments-hosted-checkout-t11).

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
- Payments go through `src/providers/payment-provider.ts`; see below.
- Tests check every response against `openapi/openapi.yaml`. Repository tests run on real
  PostgreSQL through PGlite (in process), so they need no Docker.

## Payments: hosted checkout (T11)

The donor pays on Viva's Smart Checkout page (card, Apple Pay, Google Pay, IRIS). The API only creates
the payment order, so no card data ever reaches our servers, and the Viva code logs no request or
response bodies.

1. `POST /api/v1/donations` saves a `PENDING` donation and creates a Viva order: amount in cents, our
   `ref` as `merchantTrns`, the donor's name and e-mail pre-filled, page language from `locale`,
   no instalments, and `allowRecurring: true` for `MONTHLY` so later months can be charged (T12).
   The browser goes to `checkoutUrl` (`https://demo.vivapayments.com/web/checkout?ref=<orderCode>`).
2. Viva sends the donor back to the success or failure URL of the payment source, adding the order
   code as `?s=<orderCode>` (and the transaction id as `t`).
3. The result page calls `POST /api/v1/payments/return` with `{ "orderCode": "<s>", "result":
   "success" | "failure" }`:
   - `failure` (cancelled or gave up): a `PENDING` donation becomes `CANCELLED`. The update is
     conditional, so a donation that is already `PAID` or `FAILED` is never changed. Repeating it is harmless.
   - `success` changes nothing. Only the webhook marks a donation `PAID` (T12), so the page polls
     `GET /donations/{ref}/status` with the `ref` from the response until the status is final.
   - Unknown order code: `404`.

All Viva code is in `src/providers/viva`; the rest of the API uses only the `PaymentProvider`
interface, and `src/providers/index.ts` picks the provider from the environment. Switching to
Stripe means adding `src/providers/stripe` and one line there.

| Variable | Meaning |
|---|---|
| `PAYMENT_PROVIDER` | `viva` or `stub`. Default: `stub` in development, `viva` when `NODE_ENV=production`. Production refuses `stub`. |
| `VIVA_ENV` | `demo` (test mode, default) or `live`. |
| `VIVA_CLIENT_ID`, `VIVA_CLIENT_SECRET` | Smart Checkout credentials: Viva dashboard > Settings > API Access. |
| `VIVA_SOURCE_CODE` | 4-digit payment source code: Viva dashboard > Sales > Online payments > Websites/Apps. |
| `STUB_CHECKOUT_URL` | Stub only: where the browser is sent, as `?ref=<ref>&s=<orderCode>`. Default `http://localhost:5173/donation/result`. |

Set up the payment source in the Viva demo dashboard with the public app's domain, and success and
failure pages that lead to the result page (for example `/donation/success` and `/donation/failure`;
the front end decides the paths in T17). Demo cards for testing are listed in Viva's developer docs.

The stub makes no network call and invents a 16-digit order code, so the whole flow, including
`POST /payments/return`, works locally without Viva credentials.

**For T12:** the return endpoint can mark a donation `CANCELLED` before a late payment confirmation
arrives (for example, a donor who pays in a second tab). A confirmed, verified payment should still
make the donation `PAID` whatever its status, since the money was taken.
