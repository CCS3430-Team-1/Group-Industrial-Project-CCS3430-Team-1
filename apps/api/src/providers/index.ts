import type { PaymentProvider } from "./payment-provider.js";
import { StubPaymentProvider } from "./stub/stub-provider.js";
import { loadVivaConfig, type VivaConfig } from "./viva/viva-config.js";
import { VivaPaymentProvider } from "./viva/viva-provider.js";

export const PAYMENT_PROVIDERS = ["viva", "stub"] as const;

export type PaymentConfig =
  | { provider: "viva"; viva: VivaConfig }
  /** Development only: no network, the browser goes straight to `stubCheckoutUrl`. */
  | { provider: "stub"; stubCheckoutUrl: string };

/**
 * Reads `PAYMENT_PROVIDER` (default `viva` in production, `stub` otherwise)
 * and that provider's settings. Production refuses the stub, which takes no
 * real payments.
 */
export function loadPaymentConfig(env: NodeJS.ProcessEnv, production: boolean): PaymentConfig {
  const provider = env.PAYMENT_PROVIDER ?? (production ? "viva" : "stub");

  if (provider === "viva") return { provider, viva: loadVivaConfig(env) };

  if (provider === "stub") {
    if (production) {
      throw new Error("PAYMENT_PROVIDER=stub is development-only and cannot run with NODE_ENV=production.");
    }
    return { provider, stubCheckoutUrl: env.STUB_CHECKOUT_URL ?? "http://localhost:5173/donation/result" };
  }

  throw new Error(`PAYMENT_PROVIDER must be one of ${PAYMENT_PROVIDERS.join(", ")}.`);
}

export function createPaymentProvider(config: PaymentConfig): PaymentProvider {
  return config.provider === "viva"
    ? new VivaPaymentProvider(config.viva)
    : new StubPaymentProvider(config.stubCheckoutUrl);
}

/** One line for the start-up log, without secrets. */
export function describePaymentConfig(config: PaymentConfig): string {
  return config.provider === "viva"
    ? `Payments: Viva (${config.viva.environment === "demo" ? "demo, test mode" : "live"}).`
    : "Payments: stub provider, no real payments will be taken.";
}
