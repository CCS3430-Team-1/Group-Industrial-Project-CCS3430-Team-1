export interface Config {
  port: number;
  production: boolean;
  databaseUrl: string;
  /** Where the development stub provider sends the browser instead of a real checkout. */
  stubCheckoutUrl: string;
}

/** Reads configuration from environment variables (ADR 0001: nothing secret is committed). */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set.");

  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`PORT is not a valid port: ${env.PORT}`);

  return {
    port,
    production: env.NODE_ENV === "production",
    databaseUrl,
    stubCheckoutUrl: env.STUB_CHECKOUT_URL ?? "http://localhost:5173/donation/result",
  };
}
