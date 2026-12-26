import cookieParser from "cookie-parser";
import express, { Router } from "express";
import type { AppConfig } from "./config.js";
import { errorHandler, notFound } from "./http/errors.js";
import { keepRawBody } from "./http/raw-body.js";
import { createDonationRateLimit, type DonationRateLimitOptions } from "./middleware/donation-rate-limit.js";
import { createLoginRateLimit, type LoginRateLimitOptions } from "./middleware/login-rate-limit.js";
import { createRequireRole } from "./middleware/require-role.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";
import type { AdminService } from "./modules/admin/admin.service.js";
import { MANAGER_ONLY, STAFF_ROLES } from "./modules/auth/roles.js";
import { authRoutes } from "./modules/auth/routes.js";
import type { UserStore } from "./modules/auth/user-store.js";
import { adminContentRoutes, contentRoutes } from "./modules/content/content.routes.js";
import type { ContentService } from "./modules/content/content.service.js";
import { donationRoutes } from "./modules/donations/donation.routes.js";
import type { DonationService } from "./modules/donations/donation.service.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import type { PaymentEventService } from "./modules/payments/payment-events.service.js";
import { paymentRoutes } from "./modules/payments/payment.routes.js";
import { reportRoutes } from "./modules/reports/reports.routes.js";
import type { ReportService } from "./modules/reports/reports.service.js";
import { subscriptionRoutes } from "./modules/subscriptions/subscription.routes.js";
import type { SubscriptionService } from "./modules/subscriptions/subscription.service.js";

export const API_BASE_PATH = "/api/v1";

export interface AppDeps {
  config: AppConfig;
  users: UserStore;
  donations: DonationService;
  /** Payment webhooks. */
  paymentEvents: PaymentEventService;
  /** Monthly donations: cancellation (the renewal job runs from index.ts). */
  subscriptions: SubscriptionService;
  content: ContentService;
  /** Donation list, newsletter opt-ins and CSV exports for managers. */
  admin: AdminService;
  /** Totals, monthly trend and split for managers and reporters. */
  reports: ReportService;
  isDatabaseUp: () => Promise<boolean>;
  /** Overrides the default login rate limits (used by tests). */
  loginRateLimit?: LoginRateLimitOptions;
  /** Overrides the default limit on new donations (used by tests). */
  donationRateLimit?: DonationRateLimitOptions;
}

/** Builds the Express app. Dependencies are passed in so tests can use fakes. */
export function createApp(deps: AppDeps) {
  const { config, users } = deps;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(securityHeaders);
  // Viva's webhook events are a few kB with ~90 fields; they also keep the
  // raw text for the order code. Every other body is small.
  app.use(`${API_BASE_PATH}/webhooks`, express.json({ limit: "100kb", verify: keepRawBody }));
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());

  const requireRole = createRequireRole({ users, jwtSecret: config.auth.jwtSecret });

  const router = Router();

  // Public endpoints.
  router.use(healthRoutes(deps.isDatabaseUp));
  router.use(contentRoutes(deps.content));
  router.use(donationRoutes(deps.donations, createDonationRateLimit(deps.donationRateLimit)));
  router.use(subscriptionRoutes(deps.subscriptions));
  router.use(paymentRoutes(deps.donations, deps.paymentEvents));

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
  // Mount admin and report routers after these lines and they are protected
  // without extra code.
  router.use("/admin", requireRole(MANAGER_ONLY));
  router.use("/reports", requireRole(STAFF_ROLES));

  // Donor data and figures must not stay in a browser or proxy cache.
  router.use(["/admin", "/reports"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  router.use("/admin", adminRoutes(deps.admin), adminContentRoutes(deps.content));
  router.use("/reports", reportRoutes(deps.reports));

  app.use(API_BASE_PATH, router);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
