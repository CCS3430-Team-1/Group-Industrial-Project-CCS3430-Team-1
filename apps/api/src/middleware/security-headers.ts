import type { RequestHandler } from "express";

/**
 * Headers for every API reply. The API sends only JSON and CSV files, so a
 * browser never has a reason to run, frame or guess the type of anything
 * from it. The pages themselves are served by the web container, which sets
 * its own headers (docs/security.md).
 */
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
  next();
};
