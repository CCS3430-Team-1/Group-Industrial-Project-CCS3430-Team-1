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
  /** SMTP and addresses for the donor and WE LEAD e-mails. */
  email: EmailConfig;
  auth: AuthConfig;
}

const MIN_SECRET_LENGTH = 32;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set and at least ${MIN_SECRET_LENGTH} characters long.`);
  }

  const production = env.NODE_ENV === "production";

  return {
    port: Number(env.PORT ?? 3000),
    trustProxy: Number(env.TRUST_PROXY ?? 0),
    production,
    payments: loadPaymentConfig(env, production),
    renewalsEnabled: env.RENEWALS_ENABLED !== "false",
    email: loadEmailConfig(env, production),
    auth: {
      jwtSecret,
      cookieSecure: env.COOKIE_SECURE !== "false",
    },
  };
}
