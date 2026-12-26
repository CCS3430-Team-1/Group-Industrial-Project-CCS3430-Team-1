# public-web

The donor-facing React app: the donation page and the pages donors come back to after paying.
React 19 + TypeScript, built with Vite, routed with React Router, translated with react-i18next.

## Run it

```sh
cd packages/ui && npm ci && npm run build   # shared components, once
cd ../../apps/public-web
npm install
npm run dev        # http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on port 5173 (the API's default links point here); `/api` goes to the API on port 3000 |
| `npm run dev:mock` | The same, with `/api` going to the Prism mock server (`docker compose up -d mock`, port 4010) |
| `npm run build` | Type check, then production build into `dist/` (not committed) |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint, including the "no hard-coded text" rule below |
| `npm test` | Vitest: routing and translation checks |

## Pages

All paths are in `src/routes.ts`.

| Path | Page |
|---|---|
| `/` | Redirects to `/donation` |
| `/donation` | Donation page (T16, #27) |
| `/donation/success`, `/donation/failure` | Viva's success and failure URLs. Set these on the Viva payment source (T17, #28) |
| `/donation/result` | Where the API's `stub` provider sends the browser (`STUB_CHECKOUT_URL`); handled as a success return |
| `/donation/thank-you`, `/donation/failed`, `/donation/cancelled` | Result pages, with `?ref=<donation ref>` (T17, #28) |
| `/donation/cancel` | Stops a monthly donation, with `?token=<token>` from the donor's first confirmation e-mail (#65) |
| `/privacy` | Privacy notice, linked from the donation form and the footer (#68) |
| anything else | Not found |

## Checkout hand-off and result pages (T17, #28)

1. **Hand-off:** the form sends the browser to the `checkoutUrl` from `POST /donations` (see below).
2. **Return:** Viva sends the donor to `/donation/success` or `/donation/failure` with the order code
   as `?s=`. The page shows "Confirming your donation…" and reports the return
   (`POST /payments/return`, `result: success | failure`); `failure` cancels a still-pending donation.
   A server error or dropped connection is retried twice, a second apart, before the page offers "Try again".
3. **Waiting:** only Viva's webhook marks a donation paid, so while it is `PENDING` the page checks
   `GET /donations/{ref}/status` every 2 seconds, up to 20 times. After that it says the confirmation
   e-mail will follow and offers "Check again". All of this is in `src/donation/paymentReturn.ts`.
4. **Result:** `PAID` goes to the thank-you page, `FAILED` to failed, `CANCELLED` to cancelled, each
   with `?ref=`. A missing or unknown order code shows "We couldn't find this donation".

The result pages show the amount and frequency ("Monthly donation of €12.50"). After a reload they
fetch it again by `ref`, and if `ref` belongs to another outcome they move to the right page.
- **Thank-you:** the confirmation e-mail note and, for monthly donations, the monthly charge and cancel link.
- **Failed / cancelled:** "Try payment again" / "Return to donation form" open the form with the same
  amount and frequency, and the IBAN card offers a bank transfer instead. Failed also points to
  hello@joinwelead.org.

**Stopping a monthly donation** (`/donation/cancel?token=…`, #65): the API's `CANCEL_PAGE_URL` points here. The
page asks first and calls `POST /subscriptions/cancel` only when the donor presses the button, because mail
scanners open links. Then it shows the day it stopped; using the link again shows the same day. A link with a
missing or unknown token points back to the e-mail and to hello@joinwelead.org, and after a server error or
without a connection the donor can press the button again.

**Trying it locally** with the API's stub provider (`PAYMENT_PROVIDER=stub`): donate on `/donation`,
and the stub sends you straight back to `/donation/result?ref=…&s=<orderCode>`. Mark it paid with the
webhook call in the API README (using that `s`), and the page moves on to thank-you by itself. For
the other pages, open `/donation/failure?s=<orderCode>` (cancelled), or send the `1798` failed event
first (failed).

**Viva demo (test mode):** on the payment source (Sales > Online payments > Websites/Apps) set the
success URL to `/donation/success` and the failure URL to `/donation/failure` on the public app's
domain, and pay with one of Viva's demo cards.

## Donation page

- **Content** (`GET /content?locale=`): why-donate text, up to two impact numbers, IBAN and account holder,
  all edited by WE LEAD in the admin. If it can't be loaded the page says so and offers a retry; the form
  still works.
- **Form** (`src/donation/DonationForm.tsx`): one-off or monthly, €5 / €20 / €50 or another amount (€5 to
  €10,000, `20`, `20.50` or `20,50`), full name, e-mail and the newsletter box, unticked by default.
  Fields are checked when the donor leaves them and again on submit; typing clears a field's error.
- **Submit** (`POST /donations`): sends the amount in cents and the page language, then moves the browser
  to the returned `checkoutUrl` (http or https only). Field errors from the API land on the right field;
  a provider outage (502) or no connection gets its own message, and nothing is charged.
- **Bank transfer**: "Prefer a bank transfer? (IBAN)" opens the IBAN, the account holder, a copy button and
  WE LEAD's note to e-mail the transfer details to hello@joinwelead.org.

## Privacy notice

`/privacy` tells donors what happens with their data (#68). It says the same as [`docs/privacy.md`](../../docs/privacy.md)
in plain words. If a rule changes there, change the texts under `privacy` in the translations and `LAST_UPDATED` in
`src/pages/PrivacyPage.tsx` too.

## Translations

- Every text a donor sees lives in `src/i18n/locales/<lang>.json`. Components use `t("key")`.
- `npm run lint` fails on text written straight into JSX, including `alt`, `title` and `aria-label`.
- English (`en.json`) is the reference: `t()` only accepts keys that exist there, so a typo fails the type check.
- **Adding Greek (T26, #37):** copy the keys of `en.json` into `el.json` and translate the values, keeping
  `{{placeholders}}` as they are. Greek switches on by itself once every key is translated, and the
  language switcher appears in the header. Until then Greek visitors get English, so no page mixes the two.
- The language comes from `?lang=el`, then the visitor's last choice, then the browser's languages.
  `<html lang>` and the page title follow it.

## Brand and shared components

- Brand tokens (`--wl-*`), base styles and components come from `@welead/ui` (`packages/ui`, T15).
  Build it once before running this app: `cd packages/ui && npm ci && npm run build`.
- The layout uses `PageLayout`, `HeaderBar`, `FooterBar` and `StatusBadge`; links styled as buttons use the
  `wl-btn` classes. Page-specific styles (green main area, yellow footer band, quote banner, result pages,
  following the Figma, T05 #16) are in `src/styles/global.css`.
- Colours (#5): primary `#143727`, secondary `#FFCF07`, tertiary `#E5E5E5`.
- Host Grotesk (bundled, the Figma font) has no Greek letters, so Greek text uses the system font.
- The logo and mark are in `src/assets/`, the favicon in `public/`.
