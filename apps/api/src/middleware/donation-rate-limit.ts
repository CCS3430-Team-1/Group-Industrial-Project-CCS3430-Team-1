import type { RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { rateLimited } from "../http/errors.js";

export interface DonationRateLimitOptions {
  windowMs: number;
  /** Donations that may be started per client IP in the window. */
  perIp: number;
}

/** High enough for a full room on one Wi-Fi at a WE LEAD event, low enough to stop a script. */
export const DEFAULT_DONATION_RATE_LIMIT: DonationRateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  perIp: 60,
};

/**
 * Limits `POST /donations`, which anyone can call: each request stores a
 * name and e-mail and creates an order at the payment provider. Counters are
 * in memory, as for logins (one API container, ADR 0001).
 */
export function createDonationRateLimit(
  options: DonationRateLimitOptions = DEFAULT_DONATION_RATE_LIMIT,
): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.perIp,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"),
    handler: (_req, _res, next) => next(rateLimited()),
  });
}
