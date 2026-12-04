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
  /** Where the development stub payment provider sends the browser instead of a real checkout. */
  stubCheckoutUrl: string;
  auth: AuthConfig;
}

const MIN_SECRET_LENGTH = 32;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set and at least ${MIN_SECRET_LENGTH} characters long.`);
  }

  return {
    port: Number(env.PORT ?? 3000),
    trustProxy: Number(env.TRUST_PROXY ?? 0),
    production: env.NODE_ENV === "production",
    stubCheckoutUrl: env.STUB_CHECKOUT_URL ?? "http://localhost:5173/donation/result",
    auth: {
      jwtSecret,
      cookieSecure: env.COOKIE_SECURE !== "false",
    },
  };
}
