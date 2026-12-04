import express, { type Express } from "express";
import { errorHandler, notFound } from "./http/errors.js";
import { contentRoutes } from "./modules/content/content.routes.js";
import type { ContentService } from "./modules/content/content.service.js";
import { donationRoutes } from "./modules/donations/donation.routes.js";
import type { DonationService } from "./modules/donations/donation.service.js";
import { healthRoutes } from "./modules/health/health.routes.js";

export const API_BASE_PATH = "/api/v1";

export interface AppDependencies {
  donations: DonationService;
  content: ContentService;
  isDatabaseUp: () => Promise<boolean>;
}

/** Builds the Express app. Dependencies are passed in so tests can use fakes. */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  const api = express.Router();
  api.use(healthRoutes(deps.isDatabaseUp));
  api.use(contentRoutes(deps.content));
  api.use(donationRoutes(deps.donations));

  app.use(API_BASE_PATH, api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
