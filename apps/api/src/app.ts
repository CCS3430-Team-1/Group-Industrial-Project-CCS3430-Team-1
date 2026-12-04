import cookieParser from "cookie-parser";
import express, { Router } from "express";
import type { AppConfig } from "./config.js";
import { errorHandler, notFound } from "./http/errors.js";
import { createLoginRateLimit, type LoginRateLimitOptions } from "./middleware/login-rate-limit.js";
import { createRequireRole } from "./middleware/require-role.js";
import { MANAGER_ONLY, STAFF_ROLES } from "./modules/auth/roles.js";
import { authRoutes } from "./modules/auth/routes.js";
import type { UserStore } from "./modules/auth/user-store.js";

export interface AppDeps {
  config: AppConfig;
  users: UserStore;
  /** Overrides the default login rate limits (used by tests). */
  loginRateLimit?: LoginRateLimitOptions;
}

export function createApp(deps: AppDeps) {
  const { config, users } = deps;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());

  const requireRole = createRequireRole({ users, jwtSecret: config.auth.jwtSecret });

  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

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

  app.use("/api/v1", router);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
