## Provider Choice & Cleanup
- **Selected Provider:** Viva Wallet — see [ADR 0001](../docs/adr/0001-payment-provider.md).
- **Stripe Removal:** Removed `stripetest.js` and uninstalled the `stripe` package from `package.json` following the provider decision in ADR 0001.

## Demo Payment Proof
- **Environment:** Viva Demo (`demo.vivapayments.com`)
- **Initial Transaction ID:** `6e4a55d3-7d96-4311-9149-eb07016fc35f`
- **Repeat Charge Transaction ID (if succeeded):** `183ec928-bad1-4edb-a9fe-762c8b3f3887`
- **Screenshot:** Attached in `[T07] Payment provider confirmation + test payment #18`.

## Viva Payment Methods
- **Card:** Handled natively inside Viva Smart Checkout (`checkout/v2/orders`); tested end-to-end with Viva's demo Visa card (`4147...0133`).
- **Apple Pay:** Handled natively by Viva Smart Checkout on supported Safari/iOS devices once enabled in the Viva payment source settings.
- **Google Pay:** Handled natively by Viva Smart Checkout in supported browsers once enabled in the Viva payment source settings.
- **IRIS:** Handled natively as an instant bank transfer option inside Viva Smart Checkout for Greek bank accounts.

## Monthly / Recurring Payments
- **Tested Flow:** Created an initial checkout order with `allowRecurring: true` and triggered a follow-up charge via `POST /api/transactions/{transactionId}`.
- **Result:** `<State what happened: e.g., "Worked — repeat charge succeeded with StatusId F" OR "Initial order with allowRecurring: true succeeded, and repeat API call returned [exact error/requirement from your test]">`

## Spike Lifecycle Decision
- **Decision:** Keeping this spike in `payment-poc/` on branch `18-T07-test-payment` (not merging throwaway POC code into `main`) and closing `#18` with the demo proof and findings above.