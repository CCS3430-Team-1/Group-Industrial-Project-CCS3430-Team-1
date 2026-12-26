import type { RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { rateLimited } from "../http/errors.js";

export interface LoginRateLimitOptions {
  windowMs: number;
  /** Failed attempts allowed per client IP in the window. */
  perIp: number;
  /** Failed attempts allowed per e-mail address in the window, from any IP. */
  perEmail: number;
}

export const DEFAULT_LOGIN_RATE_LIMIT: LoginRateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  perIp: 20,
  perEmail: 5,
};

function emailKey(body: unknown): string | undefined {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" ? email.trim().toLowerCase() : undefined;
}

/**
 * Two limiters for `POST /auth/login`. They count only failed attempts (status >= 400),
 * so staff who type their password right are never slowed down. Over the limit the API
 * answers 429 RATE_LIMITED with a Retry-After header.
 *
 * Counters are kept in memory, which is fine for the single API container in ADR 0001.
 * With more than one API instance, use a shared store (e.g. Redis).
 */
export function createLoginRateLimit(
  options: LoginRateLimitOptions = DEFAULT_LOGIN_RATE_LIMIT,
): RequestHandler[] {
  const common = {
    windowMs: options.windowMs,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, _res, next) => {
      console.warn(`Staff login blocked, too many attempts, from ${req.ip ?? "unknown"}.`);
      next(rateLimited());
    },
  } satisfies Parameters<typeof rateLimit>[0];

  const ip = (req: { ip?: string }) => ipKeyGenerator(req.ip ?? "unknown");

  return [
    rateLimit({ ...common, limit: options.perIp, keyGenerator: (req) => `ip:${ip(req)}` }),
    rateLimit({
      ...common,
      limit: options.perEmail,
      keyGenerator: (req) => {
        const email = emailKey(req.body);
        return email ? `email:${email}` : `ip:${ip(req)}`;
      },
    }),
  ];
}
