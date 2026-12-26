import { Router, type Request } from "express";
import { sendCsv } from "../../http/csv.js";
import {
  donationExportQuerySchema,
  donationListQuerySchema,
  donorListQuerySchema,
  optInWithdrawSchema,
  subscriptionParamsSchema,
} from "./admin.schema.js";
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
    res.json(await service.listOptIns(donorListQuerySchema.parse(req.query)));
  });

  // exportOptIns
  router.get("/opt-ins/export", async (req, res) => {
    const csv = await service.exportOptIns();
    logExport(req, "opt-ins");
    sendCsv(res, "opt-ins", csv);
  });

  // withdrawOptIn
  router.post("/opt-ins/withdraw", async (req, res) => {
    await service.withdrawOptIn(optInWithdrawSchema.parse(req.body).email);
    console.log(`Newsletter consent withdrawn by staff user ${req.user?.id ?? "unknown"}.`);
    res.status(204).end();
  });

  // listSubscriptions
  router.get("/subscriptions", async (req, res) => {
    res.json(await service.listSubscriptions(donorListQuerySchema.parse(req.query)));
  });

  // cancelSubscriptionForDonor
  router.post("/subscriptions/:id/cancel", async (req, res) => {
    const { id } = subscriptionParamsSchema.parse(req.params);
    await service.cancelSubscription(id);
    console.log(`Monthly donation ${id} stopped by staff user ${req.user?.id ?? "unknown"}.`);
    res.status(204).end();
  });

  return router;
}
