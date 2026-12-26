import { Router, type Request } from "express";
import { z } from "zod";
import { sendCsv } from "../../http/csv.js";
import { datesInOrder, datesInOrderError, periodFields } from "../../http/period.js";
import type { ReportService } from "./reports.service.js";

const periodQuerySchema = z.object(periodFields).refine(datesInOrder, datesInOrderError);
const periodOf = (req: Request) => periodQuerySchema.parse(req.query);

/**
 * Figures for managers and reporters (tag `Reports` in the contract).
 * Mounted under `/reports`, after the staff guard in app.ts.
 */
export function reportRoutes(service: ReportService): Router {
  const router = Router();

  // getTotals
  router.get("/totals", async (req, res) => {
    res.json(await service.totals(periodOf(req)));
  });

  // getMonthlyTrend
  router.get("/monthly-trend", async (req, res) => {
    res.json(await service.monthlyTrend(periodOf(req)));
  });

  // getSplit
  router.get("/split", async (req, res) => {
    res.json(await service.split(periodOf(req)));
  });

  // exportReport
  router.get("/export", async (req, res) => {
    sendCsv(res, "monthly-report", await service.exportCsv(periodOf(req)));
  });

  return router;
}
