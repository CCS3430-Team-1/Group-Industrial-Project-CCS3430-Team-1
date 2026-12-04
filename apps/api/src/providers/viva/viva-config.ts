/** `demo` is Viva's test mode (demo.vivapayments.com); `live` takes real money. */
export const VIVA_ENVIRONMENTS = ["demo", "live"] as const;
export type VivaEnvironment = (typeof VIVA_ENVIRONMENTS)[number];

export interface VivaConfig {
  environment: VivaEnvironment;
  /** Smart Checkout credentials (Viva dashboard: Settings > API Access). */
  clientId: string;
  clientSecret: string;
  /**
   * Payment source code (Viva dashboard: Sales > Online payments > Websites/Apps).
   * The source holds the success and failure URLs Viva sends the donor back to.
   */
  sourceCode: string;
  /**
   * Merchant ID and API key (Viva dashboard: Settings > API Access). Viva's
   * older API uses them for the webhook verification key and for recurring
   * charges, which Smart Checkout credentials cannot do.
   */
  merchantId: string;
  apiKey: string;
}

/** Viva hosts for one environment. */
export interface VivaEndpoints {
  /** OAuth2 token endpoint (client credentials). */
  token: string;
  /** Base URL of the Viva REST API. */
  api: string;
  /** Smart Checkout page; the order code goes in `?ref=`. */
  checkout: string;
  /** Host of Viva's older API (Basic auth with merchant ID and API key). */
  legacyApi: string;
}

export const VIVA_ENDPOINTS: Record<VivaEnvironment, VivaEndpoints> = {
  demo: {
    token: "https://demo-accounts.vivapayments.com/connect/token",
    api: "https://demo-api.vivapayments.com",
    checkout: "https://demo.vivapayments.com/web/checkout",
    legacyApi: "https://demo.vivapayments.com",
  },
  live: {
    token: "https://accounts.vivapayments.com/connect/token",
    api: "https://api.vivapayments.com",
    checkout: "https://www.vivapayments.com/web/checkout",
    legacyApi: "https://www.vivapayments.com",
  },
};

/**
 * Reads `VIVA_ENV`, `VIVA_CLIENT_ID`, `VIVA_CLIENT_SECRET`, `VIVA_SOURCE_CODE`,
 * `VIVA_MERCHANT_ID` and `VIVA_API_KEY`.
 */
export function loadVivaConfig(env: NodeJS.ProcessEnv): VivaConfig {
  const environment = env.VIVA_ENV ?? "demo";
  if (!(VIVA_ENVIRONMENTS as readonly string[]).includes(environment)) {
    throw new Error(`VIVA_ENV must be one of ${VIVA_ENVIRONMENTS.join(", ")}.`);
  }

  const missing = [
    "VIVA_CLIENT_ID",
    "VIVA_CLIENT_SECRET",
    "VIVA_SOURCE_CODE",
    "VIVA_MERCHANT_ID",
    "VIVA_API_KEY",
  ].filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(`PAYMENT_PROVIDER=viva needs ${missing.join(", ")}.`);
  }

  return {
    environment: environment as VivaEnvironment,
    clientId: env.VIVA_CLIENT_ID!.trim(),
    clientSecret: env.VIVA_CLIENT_SECRET!.trim(),
    sourceCode: env.VIVA_SOURCE_CODE!.trim(),
    merchantId: env.VIVA_MERCHANT_ID!.trim(),
    apiKey: env.VIVA_API_KEY!.trim(),
  };
}
