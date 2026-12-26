import { Router, type Request } from "express";
import { sendCsv } from "../../http/csv.js";
import { donationExportQuerySchema, donationListQuerySchema, optInListQuerySchema } from "./admin.schema.js";
import type { AdminService } from "./admin.service.js";

/** Donor data leaves the system in these files, so the log says who took it (docs/privacy.md). */
function logExport(req: Request, what: string): void {
  console.log(`Export of ${what} by staff user ${req.user?.id ?? "unknown"}.`);
}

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
    const csv = await service.exportDonations(donationExportQuerySchema.parse(req.query));
    logExport(req, "donations");
    sendCsv(res, "donations", csv);
  });

  // listOptIns
  router.get("/opt-ins", async (req, res) => {
    res.json(await service.listOptIns(optInListQuerySchema.parse(req.query)));
  });

  // exportOptIns
  router.get("/opt-ins/export", async (req, res) => {
    const csv = await service.exportOptIns();
    logExport(req, "opt-ins");
    sendCsv(res, "opt-ins", csv);
  });

  return router;
}
