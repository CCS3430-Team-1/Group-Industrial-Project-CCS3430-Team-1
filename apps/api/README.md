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
| `npm run setup` | Adds the donation page content if there is none. With `-- --demo-data` also invented donors and donations, only for the demo. Used on servers, where the seed script refuses to run. |
| `npm run staff` | Creates staff accounts, resets their passwords or turns them off (below). |

The database must be in the UTC time zone (the default of the `postgres` Docker image). The API checks this when it
starts, because times would otherwise be stored shifted.

Environment: `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), and optionally `PORT`,
`COOKIE_SECURE` (`false` only for plain-HTTP local testing) and `TRUST_PROXY` (number of proxies in
front of the API, e.g. `1` behind the `web` container in `deploy/`). With `NODE_ENV=production` the API
requires `TRUST_PROXY` and refuses `COOKIE_SECURE=false` and the `JWT_SECRET` from `.env.example`
(see `docs/security.md`). Payment settings are under
[Payments](#payments-hosted-checkout-t11) and [Webhooks and monthly donations](#webhooks-and-monthly-donations-t12),
e-mail settings under [E-mails](#e-mails-t13).

## Staff login and roles (T09)

- `POST /api/v1/auth/login` checks the e-mail and password (argon2id) and sets the `wl_session`
  cookie: a signed JWT (HS256, 8 hours), `HttpOnly; Secure; SameSite=Strict; Path=/api`.
- `GET /api/v1/auth/me` returns the logged-in user. `POST /api/v1/auth/logout` clears the cookie.
- Failed logins are rate limited: 5 per e-mail and 20 per IP in 15 minutes, then `429 RATE_LIMITED`
  with `Retry-After`. Successful logins do not count. Counters are in memory (one API container).
- Wrong password, unknown e-mail and deactivated account all get the same `401`.
- Refused and blocked logins are logged with the IP address, without the e-mail.
- Seeded accounts (local only): `manager@welead.org` and `reporter@welead.org`, password `ChangeMe123!`.
  Set `SEED_STAFF_PASSWORD` to use another one. Seeding again does not change the password of an existing account.

### Staff accounts

There is no sign-up page. Accounts are managed from the command line, with `DATABASE_URL` set:

```sh
npm run staff -- set ana@example.org MANAGER      # create, or reset the password and role
npm run staff -- deactivate ana@example.org       # works at once, also for open sessions
```

`set` prints a random password once. Only its hash is stored.

### Protecting an endpoint

Everything under `/api/v1/admin` is already `MANAGER` only, and everything under `/api/v1/reports`
is `MANAGER` or `REPORTER` (see `src/app.ts`). Mount new routers after those guards and they are
protected without extra code:

```ts
router.use("/reports", reportRoutes(service));
```

For a single route elsewhere, use `requireRole([...])` directly. It answers `401 UNAUTHORIZED` without
a valid session and `403 FORBIDDEN` for the wrong role, and sets `req.user` (`{ id, email, role }`).
The user is re-read from the database on every request, so deactivating an account takes effect
at once.

## Donations and page content (T10)

- `POST /api/v1/donations` validates the donor input (zod, mirrors `DonationCreate`), saves the donor
  (one per e-mail, case-insensitive; an unticked box never withdraws an earlier opt-in) and a
  `PENDING` donation, then asks the payment provider for a checkout URL. Provider down → `502`, the
  donation stays `PENDING`. One IP address can start 60 donations in 15 minutes, then gets `429`.
- `GET /api/v1/donations/{ref}/status` returns status, type and amount, no personal data.
- `GET /api/v1/content?locale=en|el` serves the why-donate text, impact numbers, IBAN and account
  holder from `content_blocks`; a block missing in Greek falls back to English.
- Payments go through `src/providers/payment-provider.ts`; see below.
- Tests check every response against `openapi/openapi.yaml`. Repository tests run on real
  PostgreSQL through PGlite (in process), so they need no Docker.

## Admin: donations, monthly donations, opt-ins, CSV and content (T19)

Everything here is `MANAGER` only and sent with `Cache-Control: no-store`.

- `GET /api/v1/admin/donations` lists donations, newest first. Filters: `status`, `type`, `from` and `to`
  (days in UTC, both inclusive, matched on the creation date) and `q` (part of the donor's name or
  e-mail, any case). Pages: `page` and `pageSize` (default 25, at most 100).
- `GET /api/v1/admin/opt-ins` lists donors who ticked the newsletter box, latest first, with `q` and the
  same paging. Only donors with at least one `PAID` donation are listed, because anyone can send the form
  with somebody else's e-mail (`docs/privacy.md`).
- `POST /api/v1/admin/opt-ins/withdraw` with `{ "email": "..." }` records a newsletter unsubscribe (#69). The donor leaves
  the list and the export and comes back only by ticking the box again. It answers `204` even if the address is not on the
  list, so it can be repeated. The e-mail is in the body and not in the address, to keep it out of server logs.
- `GET /api/v1/admin/subscriptions` lists the running (`active`) monthly donations, newest first, with `q` and the same paging.
- `POST /api/v1/admin/subscriptions/{id}/cancel` stops one for a donor who cannot use the cancel link (#87). It runs the same
  update as the link, so it can be repeated and keeps the first cancellation time. An unknown id gets `404`. The log has the
  subscription id and the staff user's id. The donor gets no e-mail.
- `GET /api/v1/admin/donations/export` (same filters) and `GET /api/v1/admin/opt-ins/export` download every
  matching row as CSV. The files start with a UTF-8 byte order mark so that Excel shows Greek names.
  A text that starts with `=`, `+`, `-` or `@` gets a leading `'`, because donors type their own names
  and a spreadsheet would run it as a formula. Each export is logged with the staff user's id. `src/http/csv.ts` does both, for any other export too.
- `GET` and `PUT /api/v1/admin/content` read and replace the page content of one language. All blocks are
  saved together or not at all, with the editor's user id in `updated_by`. On top of the contract's
  limits, blank texts and an IBAN with wrong check digits get `400`. The public `GET /content` may be
  cached for up to a minute.

The IBAN is stored once per language, so a new IBAN has to be saved for both `en` and `el`.

## Reports (T20)

For managers and reporters. The figures are about `PAID` donations only, and contain no donor data.

- `GET /api/v1/reports/totals`: sum, number and average.
- `GET /api/v1/reports/monthly-trend`: one row per month, oldest first. A month without donations between two
  others is there with zeros, so a chart does not skip it.
- `GET /api/v1/reports/split`: one-off against monthly donations. Every monthly charge counts as one donation.
- `GET /api/v1/reports/export`: the monthly figures of both types as CSV.

All four take `from` and `to`: days in UTC, both inclusive, matched on the **payment** date. The admin list filters
on the creation date, so the two can differ for a donation made just before midnight.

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
   - `success` changes nothing. Only the webhook marks a donation `PAID` (below), so the page polls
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
| `VIVA_MERCHANT_ID`, `VIVA_API_KEY` | Merchant ID and API key: Viva dashboard > Settings > API Access. Used for the webhook key and monthly charges. |
| `STUB_CHECKOUT_URL` | Stub only: where the browser is sent, as `?ref=<ref>&s=<orderCode>`. Default `http://localhost:5173/donation/result`. |

Set up the payment source in the Viva demo dashboard with the public app's domain, and success and
failure pages `/donation/success` and `/donation/failure` (the public app's return pages, T17). Demo cards for testing are listed in Viva's developer docs.

The stub makes no network call and invents a 16-digit order code, so the whole flow, including
`POST /payments/return`, works locally without Viva credentials.

## Webhooks and monthly donations (T12)

### Webhooks

`POST /api/v1/webhooks/viva` receives Viva's Transaction Payment Created (1796) and Transaction Failed
(1798) events; other event types get `200` and are ignored. Viva does not sign its webhooks, so the
API trusts nothing in the body: it fetches the transaction from Viva with our own credentials
(`GET /checkout/v2/transactions/{id}`) and acts on what Viva reports.

| Situation | Reply | Effect |
|---|---|---|
| Viva confirms the payment (status `F`), same order code, amount and currency | `200` | Donation `PAID` (whatever its status, even `CANCELLED`), `paid_at` and transaction id set. A first monthly payment starts the subscription. |
| Viva confirms a failed attempt | `200` | A `PENDING` donation becomes `FAILED`. A later payment on the same order still wins; `PAID` is never undone. |
| Same event again (same order, event type and transaction) | `200` | Nothing. Viva is not asked again. |
| Amount, currency or status do not match | `200` | Event stored, donation unchanged, warning logged. |
| A Viva transaction that is not one of our donations | `200` | Nothing stored (other sales on the same Viva account). |
| Viva does not know the transaction, or it has another order code | `400 INVALID_EVENT` | Nothing stored: a forged or mistaken request. |
| Body is not a Viva event | `400 VALIDATION_ERROR` | Nothing. |
| Viva or the database unreachable | `500` | Nothing stored, so Viva's hourly retry processes it later. |

Each event is stored in `payment_events` once (unique per order code, event type and transaction id)
in the same database transaction that changes the donation, without card, name, e-mail or phone.
Donations are matched by our `ref`, which Viva returns as `merchantTrns`, then by transaction id and
order code.

`GET /api/v1/webhooks/viva` returns `{ "Key": "..." }`, which Viva checks when the webhook is
registered. The API gets it from Viva with the merchant ID and API key.

**Setting up in Viva (demo):** Settings > API Access > Webhooks: add
`https://<public host>/api/v1/webhooks/viva` for Transaction Payment Created and Transaction Failed.
Viva needs a public HTTPS URL, so locally use a tunnel (ADR 0001, section 4). Also tick "Allow
recurring payments and pre-auth captures via API" in Settings > API Access.

**With the stub provider** there is no Viva to call back. To mark a local donation paid (or failed),
send the event yourself with the order code from the result page URL (`s`); the stub knows its own
orders until the API restarts:

```sh
curl -X POST http://localhost:3000/api/v1/webhooks/viva -H 'Content-Type: application/json' \
  -d '{"EventTypeId":1796,"EventData":{"TransactionId":"stub-<orderCode>-paid","OrderCode":<orderCode>}}'
```

Use `1798` and `stub-<orderCode>-failed` for a failure.

### Monthly donations

- **Start.** The first confirmed `MONTHLY` payment creates an `active` subscription, linked to the
  donation, with the first transaction id. It is billed on that day of the month (the last day in
  shorter months: 31 January, 28 February, 31 March).
- **Renewal job.** Viva does not schedule charges (ADR 0001), so the API does: shortly after start-up
  and then every hour it charges each active subscription that is due, from its first transaction
  (`POST /api/transactions/{id}` with the merchant ID and API key). Each charge is a new `MONTHLY`
  donation linked to the subscription, with `provider_order_code` = `renewal:<subscription id>:<day>`,
  so a subscription is never charged twice on one day, even if two runs overlap. A subscription is
  also never charged while an earlier charge still waits for its result.
- **Paid:** the renewal is `PAID`; the next charge is next month's billing day.
- **Declined:** the renewal is `FAILED`; the API tries again 3 days later, then 4 days after that.
  The third decline in a row stops the subscription (status `failed`); the donor can start a new
  monthly donation. A later payment resets the count.
- **Outcome unknown** (timeout, Viva error): the renewal stays `PENDING` until Viva's webhook settles
  it. If none arrives within 48 hours it counts as declined.
- **Credentials refused** (`401`): nothing was charged; the renewal record is removed, the run stops
  and the error is logged. The next hourly run tries again.
- **Cancellation.** `POST /api/v1/subscriptions/cancel` with `{ "token": "..." }` from the donor's cancel
  link sets the subscription `cancelled` (with `cancelled_at`) and stops further charges. Repeating it
  returns the first cancellation time; an unknown token gets `404`. The token is random (256 bits)
  and only its SHA-256 hash is stored, so it exists only in the e-mail. Managers can
  stop a monthly donation too, see [Admin](#admin-donations-monthly-donations-opt-ins-csv-and-content-t19).
- `RENEWALS_ENABLED=false` turns the job off (for example in a second API container). Dates are UTC.

`PaymentEventService` and `SubscriptionService` take a `PaidListener` (see `src/index.ts`), called
once for every donation that becomes `PAID`, first payments and renewals. It sends the e-mails below.
For a first monthly payment it carries `subscription.cancelToken`: the one chance to put the cancel
link in the confirmation e-mail. Errors in the listener are logged and never affect the payment.

## Clean-up of old donor data (#70)

A minute after start-up and then every day, the API applies the time limits in the
[privacy note](../../docs/privacy.md#how-long-it-is-kept) (`src/modules/donors/donor-cleanup.ts`):

- **Never paid:** donors are deleted with their attempts 90 days after the last one.
- **Paid long ago:** donors become `Deleted donor` 5 years after the end of the year of their last payment, in Greek
  time. The provider's codes and messages go too, because they lead back to the person at Viva. Amounts, dates, types and
  our own `ref` stay, so the totals do not change. Donors who get the newsletter, have a running monthly donation or
  tried to donate in the last 90 days are kept.
- The log says how many donors changed, never who. A second run changes nothing, and two containers can run it at once.
- `DONOR_CLEANUP_ENABLED=false` turns it off. What it removes comes back only from a database backup.

## E-mails (T13)

Every donation that becomes `PAID` (webhook or monthly renewal) sends two e-mails through Nodemailer
over SMTP (`src/modules/emails`):

- **Donor confirmation**, to the donor: amount, date, type and `ref`. A first monthly payment adds
  the next payment day and the cancel link, `CANCEL_PAGE_URL?token=<token>`. The token is stored only
  as a hash, so this e-mail is the only place it exists. A renewal confirmation points back to that
  first e-mail.
- **Donation certificate**, a one-page PDF attached to that confirmation (`certificate.ts`, T27): donor's name,
  amount, date and `ref`. Every payment gets one, also each month of a monthly donation. It says that it is not a
  tax receipt (#8). If it cannot be made, the confirmation goes out without it and the log says so. The font
  (DejaVu Sans, embedded) covers Latin, Greek and Cyrillic; names in other alphabets may show as boxes.
- **WE LEAD notification**, to `WELEAD_NOTIFY_EMAIL`: the donor's name, e-mail, amount, date and time
  (Athens time), type and `ref`. Its Reply-To is the donor, so replying writes to them.

Both are plain HTML with a plain-text version. They are sent independently: if one fails, the other
still goes, and the failure is logged with the `ref` only. A failed e-mail is not retried. The payment
is already saved, and the webhook still gets `200`. If the donor's first monthly confirmation fails,
the log says so, because that donor has no cancel link.

**Development:** `docker compose up` starts **Mailpit**, a test inbox. With the default settings every
e-mail goes there (SMTP `localhost:1025`, addresses on `.test`), so nothing reaches a real donor.
Read them at <http://localhost:8025>. With `npm run dev`, start it with `docker compose up -d mail`.

**Translation:** the texts are translation keys in `src/modules/emails/locales/en.ts`; templates never
contain text. A donor gets their language (`locale` of the donation) once `locales/el.ts` has every
key, and English until then, so no e-mail mixes the two. Amounts and dates follow the language
(`€20.00` / `20,00 €`). A test checks that each translation keeps the `{placeholders}` of the English
text. The WE LEAD notification is always in English.

**Cancel page (public app, #65):** the link opens `CANCEL_PAGE_URL` with `?token=`. That page asks the
donor to confirm and then calls `POST /api/v1/subscriptions/cancel` with the token. It must not
cancel on page load, because mail scanners open links in e-mails.

| Variable | Meaning |
|---|---|
| `SMTP_HOST`, `SMTP_PORT` | SMTP server. Default `localhost:1025` (Mailpit); in production the host is required and the port defaults to `587`. Docker Compose uses the `mail` container. |
| `SMTP_SECURE` | `true` for TLS from the start (port 465, the default there). Otherwise STARTTLS is used when the server offers it. |
| `SMTP_USER`, `SMTP_PASSWORD` | SMTP login, both or neither. |
| `MAIL_FROM` | Sender, e.g. `WE LEAD <donations@welead.gr>`. Required in production. |
| `WELEAD_NOTIFY_EMAIL` | The WE LEAD inbox for notifications. Required in production. |
| `CANCEL_PAGE_URL` | The public app's cancel page. Default `http://localhost:5173/donation/cancel`; required and `https` in production. |
