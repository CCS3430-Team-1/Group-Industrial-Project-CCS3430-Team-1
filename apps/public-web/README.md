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
| `npm run dev` | Dev server on port 5173 (the API's default links point here) |
| `npm run build` | Type check, then production build into `dist/` (not committed) |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint, including the "no hard-coded text" rule below |
| `npm test` | Vitest: routing and translation checks |

## Pages

All paths are in `src/routes.ts`.

| Path | Page |
|---|---|
| `/` | Redirects to `/donation` |
| `/donation` | Donation page (form and content: T16, #27) |
| `/donation/success`, `/donation/failure` | Viva's success and failure URLs. Set these on the Viva payment source |
| `/donation/result` | Where the API's `stub` provider sends the browser (`STUB_CHECKOUT_URL`) |
| `/donation/thank-you`, `/donation/failed`, `/donation/cancelled` | Result pages |
| anything else | Not found |

The three return URLs show a "Confirming your donation…" state. T17 (#28) reports the return to the API
(`POST /payments/return`), polls the donation status and moves on to the right result page.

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
