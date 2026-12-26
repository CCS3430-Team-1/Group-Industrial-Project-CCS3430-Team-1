import nodemailer from "nodemailer";
import type { EmailConfig } from "./email-config.js";

export type EmailAddress = string | { name: string; address: string };

export interface EmailMessage {
  to: EmailAddress;
  replyTo?: EmailAddress;
  subject: string;
  /** Plain-text version, for mail clients that do not show HTML. */
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

/** Sends one e-mail. Rejects if the SMTP server does not accept it. */
export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Nodemailer over SMTP (ADR 0001). The timeouts are short because e-mails
 * are sent while Viva waits for the webhook reply.
 */
export function createSmtpMailer(config: EmailConfig): Mailer {
  const { host, port, secure, user, password } = config.smtp;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && password ? { user, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return {
    async send(message) {
      await transport.sendMail({ from: config.from, ...message });
    },
  };
}
