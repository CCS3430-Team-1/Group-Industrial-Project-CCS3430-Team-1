import { loadEmailConfig, type EmailConfig } from "./modules/emails/email-config.js";
import { loadPaymentConfig, type PaymentConfig } from "./providers/index.js";

export interface AuthConfig {
  /** Secret used to sign session JWTs (HS256). At least 32 characters. */
  jwtSecret: string;
  /** Send the session cookie with the Secure flag. Only turn off for plain-HTTP local dev. */
  cookieSecure: boolean;
}

export interface AppConfig {
  port: number;
  /** Value for Express "trust proxy": number of proxy hops in front of the API (0 = none). */
  trustProxy: number;
  /** NODE_ENV=production. */
  production: boolean;
  /** Which payment provider takes donations, and its settings. */
  payments: PaymentConfig;
  /** Run the monthly renewal job in this process (RENEWALS_ENABLED, default true). */
  renewalsEnabled: boolean;
  /** Run the daily clean-up of old donor data in this process (DONOR_CLEANUP_ENABLED, default true). */
  donorCleanupEnabled: boolean;
  /** SMTP and addresses for the donor and WE LEAD e-mails. */
  email: EmailConfig;
  auth: AuthConfig;
}

const MIN_SECRET_LENGTH = 32;
/** The secret in .env.example and docker-compose.yml. Public, so anyone could sign a session with it. */
const PUBLISHED_JWT_SECRET = "local-dev-only-secret-change-me-0123456789";

/** Behind a proxy every visitor has the proxy's IP unless this is right, and rate limits count per IP. */
function loadTrustProxy(value: string | undefined, production: boolean): number {
  if (!value && production) {
    throw new Error("TRUST_PROXY must be set when NODE_ENV=production: the number of proxies in front of the API.");
  }
  if (value && !/^[0-9]+$/.test(value)) throw new Error("TRUST_PROXY must be a whole number.");
  return Number(value || 0);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set and at least ${MIN_SECRET_LENGTH} characters long.`);
  }

  const production = env.NODE_ENV === "production";
  if (production && jwtSecret === PUBLISHED_JWT_SECRET) {
    throw new Error("JWT_SECRET is the published development secret. Set your own when NODE_ENV=production.");
  }
  if (production && env.COOKIE_SECURE === "false") {
    throw new Error("COOKIE_SECURE=false is for local development and cannot run with NODE_ENV=production.");
  }

  return {
    port: Number(env.PORT ?? 3000),
    trustProxy: loadTrustProxy(env.TRUST_PROXY, production),
    production,
    payments: loadPaymentConfig(env, production),
    renewalsEnabled: env.RENEWALS_ENABLED !== "false",
    donorCleanupEnabled: env.DONOR_CLEANUP_ENABLED !== "false",
    email: loadEmailConfig(env, production),
    auth: {
      jwtSecret,
      cookieSecure: env.COOKIE_SECURE !== "false",
    },
  };
}
