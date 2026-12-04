import cookieParser from "cookie-parser";
import express, { Router } from "express";
import type { AppConfig } from "./config.js";
import { errorHandler, notFound } from "./http/errors.js";
import { createLoginRateLimit, type LoginRateLimitOptions } from "./middleware/login-rate-limit.js";
import { createRequireRole } from "./middleware/require-role.js";
import { MANAGER_ONLY, STAFF_ROLES } from "./modules/auth/roles.js";
import { authRoutes } from "./modules/auth/routes.js";
import type { UserStore } from "./modules/auth/user-store.js";
import { contentRoutes } from "./modules/content/content.routes.js";
import type { ContentService } from "./modules/content/content.service.js";
import { donationRoutes } from "./modules/donations/donation.routes.js";
import type { DonationService } from "./modules/donations/donation.service.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { paymentRoutes } from "./modules/payments/payment.routes.js";

export const API_BASE_PATH = "/api/v1";

export interface AppDeps {
  config: AppConfig;
  users: UserStore;
  donations: DonationService;
  content: ContentService;
  isDatabaseUp: () => Promise<boolean>;
  /** Overrides the default login rate limits (used by tests). */
  loginRateLimit?: LoginRateLimitOptions;
}

/** Builds the Express app. Dependencies are passed in so tests can use fakes. */
export function createApp(deps: AppDeps) {
  const { config, users } = deps;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());

  const requireRole = createRequireRole({ users, jwtSecret: config.auth.jwtSecret });

  const router = Router();

  // Public endpoints.
  router.use(healthRoutes(deps.isDatabaseUp));
  router.use(contentRoutes(deps.content));
  router.use(donationRoutes(deps.donations));
  router.use(paymentRoutes(deps.donations));

  router.use(
    "/auth",
    authRoutes({
      users,
      requireRole,
      jwtSecret: config.auth.jwtSecret,
      cookieSecure: config.auth.cookieSecure,
      loginRateLimit: createLoginRateLimit(deps.loginRateLimit),
    }),
  );

  // Role checks for whole areas, as in openapi.yaml (x-roles). Everything under
  // /admin is MANAGER only, everything under /reports is MANAGER or REPORTER.
  // Mount admin and report routers after these lines, e.g.
  // router.use("/admin", adminRoutes(...)), and they are protected without extra code.
  router.use("/admin", requireRole(MANAGER_ONLY));
  router.use("/reports", requireRole(STAFF_ROLES));

  app.use(API_BASE_PATH, router);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
