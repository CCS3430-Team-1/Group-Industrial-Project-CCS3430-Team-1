export interface EmailConfig {
  smtp: {
    host: string;
    port: number;
    /** TLS from the start (port 465). Otherwise STARTTLS is used when the server offers it. */
    secure: boolean;
    user: string | null;
    password: string | null;
  };
  /** Sender of every e-mail, e.g. `WE LEAD <donations@welead.gr>`. */
  from: string;
  /** The WE LEAD inbox told about every paid donation. */
  notifyTo: string;
  /** The public app's page that cancels a monthly donation; the link adds `?token=...`. */
  cancelPageUrl: string;
}

/**
 * Reads the SMTP settings. Outside production everything has a default that
 * points at the Mailpit test inbox (`localhost:1025`, `.test` addresses), so
 * no real e-mail goes out during development. Production must set the
 * server, sender, WE LEAD inbox and cancel page itself.
 */
export function loadEmailConfig(env: NodeJS.ProcessEnv, production: boolean): EmailConfig {
  const setting = (name: string, developmentDefault: string): string => {
    const value = env[name]?.trim();
    if (value) return value;
    if (production) throw new Error(`${name} must be set when NODE_ENV=production.`);
    return developmentDefault;
  };

  const host = setting("SMTP_HOST", "localhost");
  const port = Number(env.SMTP_PORT || (production ? 587 : 1025));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a port number.");
  }

  const user = env.SMTP_USER?.trim() || null;
  const password = env.SMTP_PASSWORD || null;
  if (!user !== !password) throw new Error("SMTP_USER and SMTP_PASSWORD must be set together.");

  const cancelPageUrl = setting("CANCEL_PAGE_URL", "http://localhost:5173/donation/cancel");
  let url: URL;
  try {
    url = new URL(cancelPageUrl);
  } catch {
    throw new Error("CANCEL_PAGE_URL must be a full URL, e.g. https://donate.welead.gr/donation/cancel.");
  }
  if (production && url.protocol !== "https:") throw new Error("CANCEL_PAGE_URL must use https in production.");

  return {
    smtp: {
      host,
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
      user,
      password,
    },
    from: setting("MAIL_FROM", "WE LEAD <donations@welead.test>"),
    notifyTo: setting("WELEAD_NOTIFY_EMAIL", "team@welead.test"),
    cancelPageUrl,
  };
}

/** One line for the start-up log, without secrets. */
export function describeEmailConfig(config: EmailConfig): string {
  return `E-mail: SMTP ${config.smtp.host}:${config.smtp.port}, WE LEAD notifications to ${config.notifyTo}.`;
}
