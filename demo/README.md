# Online demo

<https://ccs3430-team-1.github.io/Group-Industrial-Project-CCS3430-Team-1/>

GitHub Pages only serves files, so there is no server behind the demo. `src/install.ts` answers the calls to `/api/v1` in the visitor's browser and keeps the data in its local storage. Nobody can see what somebody else enters.

- **Real:** both sites, and the API's validation, services, reports, CSV files, e-mail texts and demo donors (`apps/api`).
- **Replaced:** the database (`src/repositories.ts`), the routes (`src/api.ts`), Viva (`checkout/`) and the mail server (`inbox/`).
- **Missing:** the certificate PDF, later monthly charges and everything about security. The bank account is made up.

This is not the deployment for WE LEAD. That one is in [`deploy/`](../deploy), with the [deployment guide](../docs/deployment.md).

`.github/workflows/demo.yml` builds the demo in every pull request and publishes it after a merge into `main`. A new endpoint in `openapi.yaml` also needs a route in `src/api.ts`; a test fails until it has one.

To build it yourself, install `packages/ui` (and build it), `apps/api`, `apps/public-web`, `apps/admin-web` and `demo` with `npm ci`, then run `npm run build` in `demo`.
