# Test plan

What is tested, where, and how to run it (T24, #35).

## Levels

| Level | Where | Covers |
|---|---|---|
| API tests | `apps/api/test` | Every endpoint, roles, payments and webhooks, monthly renewals, e-mails, clean-up, and that the API matches `openapi.yaml`. They use a real PostgreSQL in the process (PGlite). |
| Component and page tests | `packages/ui`, `apps/*/src` | Components, forms, error messages and pages, with the API replaced. |
| End-to-end tests | `e2e/tests` | Both sites, built as for production, with the real API and database, in a browser. |

All of them run in CI on every pull request.

## End-to-end tests

**Donations** (`donation.spec.ts`), in desktop Chrome and in an iPhone-sized Safari (WebKit):

| Test | Expected result |
|---|---|
| One-off, paid | The right amount reaches Viva. Thank-you page, one e-mail with the certificate. |
| One-off, confirmed late | The page waits, then moves to the thank-you page by itself. |
| Failed | Explained, with the IBAN. No e-mail. "Try payment again" keeps the amount. |
| Cancelled | Cancelled page, no e-mail. |
| Monthly | Viva is asked to allow later charges. The link in the e-mail stops the donation. |
| Mistakes in the form | Every mistake is listed and nothing is sent. |
| Greek | From the form to the thank-you page. |

**Staff** (`staff.spec.ts`), in desktop Chrome:

| Test | Expected result |
|---|---|
| Signing in and out | A wrong password is refused. Visitors get the page they asked for after signing in. Pages are closed after signing out. |
| Manager: donations | Search and filters find a new donation, and the CSV has only that one. |
| Manager: monthly donations | Only running monthly donations are listed. A stopped one is gone from the list. |
| Manager: opt-ins | Only people who ticked the box are listed. A removed person is gone from the list and the CSV. |
| Manager: content | A changed text appears on the donation page. |
| Reporter: reports | The totals grow with a new donation. The CSV has no names or e-mails. |
| Reporter: access | Donations, monthly donations, opt-ins and content are refused, on the site and in the API. |

## What is replaced

- **Viva.** A stand-in answers the API's calls the way Viva does and sends the same webhooks (`apps/api/test/e2e/fake-viva.ts`). Viva's checkout page is not automated, because that is slow and breaks when Viva changes it.
- **The mail server.** It keeps the e-mails so that the tests can read them.

Not covered here: monthly renewals (in the API tests), and a payment on Viva's real test page. Try that one by hand on the demo with Viva's test cards after every deployment.

## Running them

Docker is not needed. Install the packages of the API, `packages/ui` and both sites first (see the [README](../README.md#testing--ci)) and build `packages/ui`. Then:

```bash
cd e2e
npm ci
npx playwright install chromium webkit   # once
npm test
npm test -- --headed --project=donations # watch it in a browser
```

The tests use ports 3100, 3101, 5273 and 5274, so the development servers can stay on. Each run starts with an empty database and the seed data. If a run fails in CI, the report is attached to it as `playwright-report`.
