<div align="center">

<picture>
  <img src="docs/assets/banner.svg" alt="WE LEAD Donation Platform" width="100%" />
</picture>

<br />

[![CI](https://github.com/CCS3430-Team-1/Group-Industrial-Project-CCS3430-Team-1/actions/workflows/ci.yml/badge.svg)](https://github.com/CCS3430-Team-1/Group-Industrial-Project-CCS3430-Team-1/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-143727?style=flat-square&logo=react&logoColor=FFCF07)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-143727?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1-6BA539?style=flat-square&logo=openapiinitiative&logoColor=white)
[![License](https://img.shields.io/badge/License-MIT-FFCF07?style=flat-square&labelColor=143727)](LICENSE)

<p align="center">
  <strong>Online donation platform and staff reporting portal for <a href="https://joinwelead.org">WE LEAD</a>.</strong><br />
  Built as a modular TypeScript monorepo supporting one-off &amp; recurring donations via Viva Smart Checkout, automated bilingual e-mails, and role-based admin analytics.
</p>

<p align="center">
  <strong><a href="https://ccs3430-team-1.github.io/Group-Industrial-Project-CCS3430-Team-1/">Try the online demo</a></strong>
</p>

<p align="center">
  <a href="#online-demo">Online Demo</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#brand--shared-ui-library">Brand &amp; UI</a> ·
  <a href="#api-contract">API Contract</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#testing--ci">Testing &amp; CI</a> ·
  <a href="#documentation">Docs</a>
</p>

</div>

---

## About the Project

**[WE LEAD](https://joinwelead.org)** is an independent non-profit, founded in 2023 by Libra Philanthropies, that helps women enter, grow, and lead in tech and innovation in Greece.

This platform expands `joinwelead.org` with a standalone, brand-matched donation experience and a secure staff back office:

| Capability | What it delivers |
|---|---|
| **One-off & Monthly Donations** | Preset €5 / €20 / €50 amounts plus custom amounts (€5–€10,000), one-off or recurring monthly billing, IBAN bank transfer option, and unticked newsletter opt-in. |
| **Hosted Checkout (PCI-free)** | Card, Apple Pay, Google Pay, and IRIS handled on **Viva Smart Checkout** behind a swappable `PaymentProvider` interface — zero card data touches our servers. |
| **Webhooks & Recurring Engine** | Idempotent Viva webhook verification (`GET /checkout/v2/transactions/{id}`), scheduled monthly renewal job with retry schedule (day +3, +4), and 256-bit self-service cancel tokens. |
| **Automated E-mails** | Transactional donor confirmations (English and Greek) and WE LEAD staff notifications via Nodemailer / SMTP, with Mailpit as local test inbox. |
| **Role-Based Admin Portal** | `MANAGER` access to filterable donation lists, running monthly donations (with a stop button), opt-in lists, CSV exports, and CMS content editing; `REPORTER` read-only access to aggregated totals, monthly trends, and summary exports. |
| **Shared Branded UI (`@welead/ui`)** | Accessible React component library with WE LEAD design tokens (`#143727`, `#FFCF07`, `#E5E5E5`, Host Grotesk) shared across both front-end apps. |

---

## Online Demo

| Page | What to try |
|---|---|
| **[Donation site](https://ccs3430-team-1.github.io/Group-Industrial-Project-CCS3430-Team-1/)** | Donate once or every month, in English or Greek. A pretend payment page lets you pay, have the card refused, or go back. |
| **[Staff site](https://ccs3430-team-1.github.io/Group-Industrial-Project-CCS3430-Team-1/staff/)** | Sign in as `manager@welead.org` or `reporter@welead.org`, password `ChangeMe123!`. Managers can search and export donations, stop a monthly one and change the donation page. |
| **[Inbox](https://ccs3430-team-1.github.io/Group-Industrial-Project-CCS3430-Team-1/inbox/)** | The e-mails that the donor and WE LEAD would get, with the link that stops a monthly donation. |

No real donations: no money moves, no e-mail is sent, and everything you enter stays in your own browser. The donors are invented. The demo runs the real sites with the API's own code in the browser, without a server, Viva or a database ([how it works](demo/README.md)). To run the full platform, see the [deployment guide](docs/deployment.md).

---

## Screenshots

### Public Donor App (`apps/public-web`)

<table>
  <tr>
    <th width="68%">Desktop — Donation Form &amp; Impact Overview</th>
    <th width="32%">Mobile — Responsive View</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-public-desktop.png" alt="WE LEAD Public Donation App — Desktop view" width="100%" />
    </td>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-public-mobile.png" alt="WE LEAD Public Donation App — Mobile view" width="100%" />
    </td>
  </tr>
</table>

<details>
  <summary><strong>Preview accessible form validation &amp; error summary (<code>FormErrorSummary</code> + <code>FieldError</code>)</strong></summary>
  <br />
  <p align="center">
    <img src="docs/assets/screenshot-public-validation.png" alt="Public Donation Form — Accessible validation summary and inline field errors" width="88%" />
  </p>
</details>

### Admin Staff Portal (`apps/admin-web`)

<table>
  <tr>
    <th width="50%">Donations Table, Filters &amp; Status Badges</th>
    <th width="50%">Staff Sign-In &amp; Validation</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-admin-donations.png" alt="WE LEAD Admin Portal — Donations table with search, status filter, badges, and pagination" width="100%" />
    </td>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-admin-login.png" alt="WE LEAD Admin Portal — Staff sign-in screen with form error summary" width="100%" />
    </td>
  </tr>
  <tr>
    <th>Reports for Managers &amp; Reporters</th>
    <th>Donation Page Content</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-admin-reports.png" alt="WE LEAD Admin Portal — Reports with totals, monthly trend, and one-off against monthly donations" width="100%" />
    </td>
    <td align="center" valign="top">
      <img src="docs/assets/screenshot-admin-content.png" alt="WE LEAD Admin Portal — Form for the donation page text, impact numbers, and bank account" width="100%" />
    </td>
  </tr>
</table>

---

## Architecture

The contract between front end and back end is strictly governed by **[`openapi/openapi.yaml`](openapi/openapi.yaml)** (OpenAPI 3.1). Apps never import each other's internals; the two React SPAs share only `@welead/ui` and generated OpenAPI types.

```mermaid
flowchart LR
  subgraph FrontEnds["Front-End Apps (React 19 + Vite)"]
    PUB["apps/public-web<br/>Donor App :5173"]
    ADM["apps/admin-web<br/>Staff Portal :5174"]
    UI["packages/ui<br/>@welead/ui"]
    PUB --> UI
    ADM --> UI
  end

  subgraph Backend["Back-End & Data"]
    API["apps/api<br/>Express + TypeScript :3000"]
    DB[("PostgreSQL 16<br/>Prisma ORM :5432")]
    JOB["Hourly Renewal Job<br/>Monthly Subscriptions"]
    API --> DB
    JOB --> API
  end

  subgraph External["External & Dev Services"]
    VIVA["Viva Smart Checkout<br/>&amp; Webhooks"]
    MAIL["SMTP / Mailpit<br/>Inbox :8025"]
    MOCK["Prism Mock Server<br/>OpenAPI :4010"]
  end

  PUB -- "REST /api/v1" --> API
  ADM -- "REST /api/v1 + wl_session" --> API
  PUB -. "Dev mock" .-> MOCK
  ADM -. "Dev mock" .-> MOCK
  API -- "Create order / verify tx" --> VIVA
  VIVA -- "POST /webhooks/viva" --> API
  API -- "Donor &amp; WE LEAD e-mails" --> MAIL
```

### Payment & Privacy Guarantees

- **Zero card storage:** Donors pay on Viva's hosted checkout; the API only creates orders and verifies webhook transactions server-to-server.
- **Webhook-authoritative status:** A donation transitions to `PAID` strictly after server-side confirmation from Viva — never from browser redirects alone.
- **Public references only:** Donations are publicly addressed by an unguessable `ref`, never by sequential database IDs.
- **Role isolation:** Staff sessions use `argon2id` password hashing + `HttpOnly; Secure; SameSite=Strict` signed JWT cookies (`wl_session`), rate-limited on failed logins. Reporters never receive donor PII.

---

## Brand & Shared UI Library

All front-end interfaces consume **[`@welead/ui`](packages/ui/README.md)**, built on plain CSS custom properties (`@welead/ui/tokens.css` & `@welead/ui/styles.css`) aligned with WE LEAD's official identity:

| Token | Value | Swatch | Usage |
|---|---|---|---|
| `--wl-color-primary` | `#143727` | ![#143727](https://img.shields.io/badge/%20-%23143727-143727?style=flat-square) | Headers, sidebar, primary buttons, table headings |
| `--wl-color-secondary` | `#FFCF07` | ![#FFCF07](https://img.shields.io/badge/%20-%23FFCF07-FFCF07?style=flat-square) | Highlight CTAs, active presets, accent cards, focus rings |
| `--wl-color-tertiary` | `#E5E5E5` | ![#E5E5E5](https://img.shields.io/badge/%20-%23E5E5E5-E5E5E5?style=flat-square) | Subtle dividers and secondary surfaces |
| `--wl-font-sans` | `Host Grotesk` / `noigrotesk` | ![Typography](https://img.shields.io/badge/Font-Host%20Grotesk-143727?style=flat-square) | Primary UI typeface with system sans fallback |

### Exported Components

| Category | Components | Highlights |
|---|---|---|
| **Buttons** | `Button`, `ButtonGroup` | `primary`, `secondary`, `outline`, `ghost`, `danger` variants; sizes `sm`/`md`/`lg`; `loading` spinner + `aria-busy`; attached toggle groups |
| **Inputs** | `Input`, `TextArea`, `Select`, `Checkbox` | Automatic `id` / `htmlFor` / `aria-describedby` / `aria-invalid` wiring; `prefix`/`suffix` affixes (`€`, `EUR`) |
| **Form Errors** | `FieldError`, `FormErrorSummary` (`FormError`) | `role="alert"` inline errors + dismissible summary banner with clickable `#fieldId` anchor links |
| **Tables** | `Table`, `TablePagination` | Generic typed columns, responsive horizontal scroll wrapper, keyboard-activatable rows, loading/empty states, pagination controls |
| **Layout & Status** | `PageLayout`, `HeaderBar`, `FooterBar`, `Container`, `Card`, `Stack`, `StatusBadge` | Skip-to-content link, public & admin sidebar shells, tonal cards, semantic badges (`PAID`, `PENDING`, `FAILED`) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Front End** | React 19, TypeScript, Vite 8, `@welead/ui`, `@fontsource/host-grotesk` |
| **Back End** | Node.js 22, Express 5, TypeScript, Zod 4, Argon2, JWT, Nodemailer |
| **Database** | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), PGlite (in-process DB tests) |
| **Payments** | Viva Smart Checkout & Recurring APIs (with local `stub` provider for offline dev) |
| **API Contract** | OpenAPI 3.1 (`openapi/openapi.yaml`), generated types (`packages/api-client`), Stoplight Prism mock |
| **Testing & QA** | Vitest, React Testing Library, Supertest, AJV OpenAPI contract tests, Playwright, ESLint 10 |
| **DevOps** | Docker Compose (local: `db`, `api`, `mail`, `mock`; server: `deploy/` with Caddy and backups), GitHub Actions CI |

---

## Repository Structure

```text
.
├── apps/
│   ├── public-web/            # Donor-facing React SPA (port 5173)
│   ├── admin-web/             # Staff admin portal React SPA (port 5174)
│   └── api/                   # Express + Prisma REST API (port 3000)
│       ├── db/                # Prisma schema, SQL migrations, DBML, seed script
│       ├── src/
│       │   ├── modules/       # auth, content, donations, emails, health, payments, subscriptions
│       │   ├── providers/     # PaymentProvider interface, Viva adapter, local stub
│       │   ├── jobs/          # Hourly recurring subscription renewal scheduler
│       │   └── middleware/    # Role guards & login rate limiting
│       └── test/              # Unit, PGlite repository, and OpenAPI contract tests
├── packages/
│   ├── ui/                    # @welead/ui shared component library & brand tokens
│   └── api-client/            # Generated TypeScript types from openapi/openapi.yaml
├── openapi/
│   └── openapi.yaml           # Single source of truth API contract (v1)
├── docs/
│   ├── adr/                   # Architecture Decision Records (ADR 0001)
│   ├── assets/                # Banner & live application screenshots
│   ├── admin-guide.md         # For WE LEAD staff
│   ├── deployment.md          # How to put the platform on a server
│   ├── newsletter.md          # Staff guide: opt-ins CSV to newsletter service
│   ├── privacy.md             # What is stored about donors and for how long
│   ├── requirements.md        # Original WE LEAD client brief
│   ├── security.md            # OWASP Top 10 checklist
│   ├── soul-handoff.md        # Go-live checklist and message to SOUL
│   ├── test-plan.md           # What is tested where
│   └── user-testing.md        # Script and form for user testing
├── e2e/                       # Playwright tests of both sites with the real API
├── demo/                      # Online demo for GitHub Pages: both sites, with the API in the browser
├── deploy/                    # Docker Compose setup for a server: Caddy (HTTPS), API, database, backups
├── payment-poc/               # Early Viva Smart Checkout proof-of-concept
├── docker-compose.yml         # Local Postgres, API, Mailpit, and Prism mock services
└── .github/workflows/         # CI for api, ui, public-web, admin-web, e2e and deployment; build and publishing of the online demo
```

---

## API Contract

Base path: `/api/v1` · Monetary amounts in integer euro cents (`500`–`1000000`) · Timestamps in UTC ISO 8601.

| Group | Endpoints | Access |
|---|---|---|
| **Public** | `GET /content`, `POST /donations`, `GET /donations/{ref}/status`, `POST /subscriptions/cancel` | Public |
| **Payments** | `POST /payments/return`, `GET /webhooks/viva`, `POST /webhooks/viva` | Public / Viva |
| **Auth** | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Staff session |
| **Admin** | `GET /admin/donations`, `GET /admin/donations/export`, `GET /admin/opt-ins`, `GET /admin/opt-ins/export`, `POST /admin/opt-ins/withdraw`, `GET /admin/subscriptions`, `POST /admin/subscriptions/{id}/cancel`, `GET\|PUT /admin/content` | `MANAGER` |
| **Reports** | `GET /reports/totals`, `GET /reports/monthly-trend`, `GET /reports/split`, `GET /reports/export` | `MANAGER`, `REPORTER` |
| **System** | `GET /health` | Public |

---

## Quick Start

### Prerequisites

- **Node.js 22+** and **npm**
- **Docker** & **Docker Compose** (for PostgreSQL, Mailpit, and Prism mock server)

### 1. Start back-end infrastructure with Docker Compose

```bash
cp .env.example .env
docker compose up -d
```

This brings up:

| Service | Local URL | Purpose |
|---|---|---|
| **API** | `http://localhost:3000/api/v1/health` | Express API (uses `stub` payment provider locally) |
| **PostgreSQL** | `localhost:5432` | Database (`welead_donations`) |
| **Mailpit** | `http://localhost:8025` | Local test inbox catching all outgoing e-mails |
| **Prism Mock** | `http://localhost:4010` | OpenAPI 3.1 mock server for front-end development |

Seed local staff accounts (`manager@welead.org` and `reporter@welead.org`, password `ChangeMe123!`):

```bash
cd apps/api
npm ci
# The database from docker-compose.yml. In PowerShell: $env:DATABASE_URL = "postgresql://..."
export DATABASE_URL=postgresql://welead:password@localhost:5432/welead_donations
npm run db:schema
npm run db:seed
```

### 2. Build `@welead/ui` and run the front ends

```bash
# Build the shared UI component library
cd packages/ui
npm ci && npm run build

# Run the public donor app (http://localhost:5173)
cd ../../apps/public-web
npm ci && npm run dev

# In a second terminal — run the staff admin portal (http://localhost:5174)
cd apps/admin-web
npm ci && npm run dev
```

<details>
  <summary><strong>Environment variables reference (<code>.env.example</code>)</strong></summary>

| Variable | Default | Description |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `welead` / `password` / `welead_donations` | PostgreSQL credentials |
| `JWT_SECRET` | Dev default | HS256 secret signing `wl_session` cookies (min. 32 chars) |
| `NODE_ENV` | `development` | `production` on any public host: refuses development defaults |
| `TRUST_PROXY` | — | Number of proxies in front of the API (required in production) |
| `COOKIE_SECURE` | `true` | Set `false` only for plain-HTTP local browser testing |
| `PAYMENT_PROVIDER` | `stub` | `stub` (offline local dev) or `viva` (required in production) |
| `VIVA_ENV` | `demo` | `demo` (test mode) or `live` |
| `VIVA_CLIENT_ID` / `VIVA_CLIENT_SECRET` / `VIVA_SOURCE_CODE` | — | Viva Smart Checkout API credentials |
| `VIVA_MERCHANT_ID` / `VIVA_API_KEY` | — | Viva credentials for webhook verification & recurring renewals |
| `RENEWALS_ENABLED` | `true` | Enables the hourly recurring-donation renewal scheduler |
| `DONOR_CLEANUP_ENABLED` | `true` | Enables the daily clean-up of old donor data ([privacy note](docs/privacy.md)) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` | `localhost` / `1025` | SMTP transport (defaults to Mailpit in development) |
| `MAIL_FROM` / `WELEAD_NOTIFY_EMAIL` | `.test` defaults | Sender header and WE LEAD internal notification inbox |
| `CANCEL_PAGE_URL` | `http://localhost:5173/donation/cancel` | Base URL embedded in monthly donor self-service cancel e-mails |

</details>

---

## Testing & CI

Every pull request runs six parallel GitHub Actions jobs defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

| CI Job | Directory | Checks |
|---|---|---|
| `api` | `apps/api` | `npm ci`, OpenAPI contract + unit + PGlite repository tests (`vitest`), `prisma generate && tsc` |
| `ui` | `packages/ui` | `npm ci`, `eslint`, `tsc --noEmit`, 12 component & accessibility tests, `tsc` library build |
| `public-web` | `apps/public-web` | Builds `@welead/ui`, `npm ci`, `eslint`, `tsc --noEmit`, `vitest`, `vite build` |
| `admin-web` | `apps/admin-web` | Builds `@welead/ui`, `npm ci`, `eslint`, `tsc --noEmit`, `vitest`, `vite build` |
| `e2e` | `e2e` | Playwright tests of both sites with the real API ([test plan](docs/test-plan.md)) |
| `demo` (own workflow) | `demo` | Type check, tests and build of the online demo; published from `main` |
| `deployment` | `deploy` | Starts the server setup with Docker and checks HTTPS, headers, login, demo data, backup and restore |

Run everything locally:

```bash
# Back-end API tests (no Docker required — uses in-process PGlite)
(cd apps/api && npm ci && npm test && npm run build)

# Shared UI library
(cd packages/ui && npm ci && npm run lint && npm run typecheck && npm test && npm run build)

# Public & Admin front ends
(cd apps/public-web && npm ci && npm run lint && npm run typecheck && npm test && npm run build)
(cd apps/admin-web && npm ci && npm run lint && npm run typecheck && npm test && npm run build)

# End to end, after the installs above (no Docker required; the browsers are downloaded once)
(cd e2e && npm ci && npx playwright install chromium webkit && npm test)
```

---

## Documentation

- **[ADR 0001 — Architecture & API Contract](docs/adr/0001-architecture-and-api-contract.md)** — Stack decisions, auth model, payment lifecycle, hosting topology, and folder rules
- **[OpenAPI 3.1 Specification](openapi/openapi.yaml)** — Full machine-readable API contract
- **[API Implementation Guide](apps/api/README.md)** — Auth, Viva checkout, webhook verification, monthly renewal schedule, and e-mails
- **[`@welead/ui` Component Guide](packages/ui/README.md)** — Usage and component inventory for front-end contributors
- **[Security Checklist](docs/security.md)** — OWASP Top 10 review and what to set before going public
- **[Privacy Note](docs/privacy.md)** — Stored personal data, newsletter consent, and retention rules
- **[Staff Guide](docs/admin-guide.md)** — For WE LEAD managers and reporters: donations, exports, newsletter, page content, reports, and donor questions
- **[Deployment Guide](docs/deployment.md)** — How to put the platform on a server, with HTTPS, backups and demo data
- **[Test Plan](docs/test-plan.md)** — What is tested where, and how to run the end-to-end tests
- **[User Testing](docs/user-testing.md)** — Script, tasks, and feedback form for testing with people who have never used the platform
- **[Accessibility Check](docs/accessibility.md)** — What was checked on the donation site, what was fixed, and what is still open
- **[Newsletter Guide](docs/newsletter.md)** — How staff export opt-ins and import them into the newsletter service
- **[SOUL Hand-off Note](docs/soul-handoff.md)** — Go-live checklist and the message that asks SOUL to change the donate links
- **[Original Client Requirements Brief](docs/requirements.md)** — Initial WE LEAD requirements specification

---

<div align="center">
  <sub>CCS3430 Group Industrial Project · Team 1 · Built for <a href="https://joinwelead.org">WE LEAD</a> · Licensed under the <a href="LICENSE">MIT License</a></sub>
</div>
