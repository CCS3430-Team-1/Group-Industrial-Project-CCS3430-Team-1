import { Router } from "express";
import { sendCsv } from "../../http/csv.js";
import { donationExportQuerySchema, donationListQuerySchema, optInListQuerySchema } from "./admin.schema.js";
import type { AdminService } from "./admin.service.js";

/**
 * Donor data for managers (tag `Admin` in the contract). Mounted under
 * `/admin`, after the MANAGER-only guard in app.ts.
 */
export function adminRoutes(service: AdminService): Router {
  const router = Router();

  // listDonations
  router.get("/donations", async (req, res) => {
    res.json(await service.listDonations(donationListQuerySchema.parse(req.query)));
  });

  // exportDonations
  router.get("/donations/export", async (req, res) => {
    sendCsv(res, "donations", await service.exportDonations(donationExportQuerySchema.parse(req.query)));
  });

  // listOptIns
  router.get("/opt-ins", async (req, res) => {
    res.json(await service.listOptIns(optInListQuerySchema.parse(req.query)));
  });

  // exportOptIns
  router.get("/opt-ins/export", async (_req, res) => {
    sendCsv(res, "opt-ins", await service.exportOptIns());
  });

  return router;
}
