import { Router, type RequestHandler } from "express";
import { notFoundError } from "../../http/errors.js";
import { donationCreateSchema, donationRefSchema } from "./donation.schema.js";
import type { DonationService } from "./donation.service.js";

/** Public donation endpoints (tag `Public` in the contract). */
export function donationRoutes(service: DonationService, createLimit: RequestHandler): Router {
  const router = Router();

  // createDonation
  router.post("/donations", createLimit, async (req, res) => {
    const input = donationCreateSchema.parse(req.body);
    const checkout = await service.create(input);
    res.status(201).set("Cache-Control", "no-store").json(checkout);
  });

  // getDonationStatus
  router.get("/donations/:ref/status", async (req, res) => {
    const ref = donationRefSchema.safeParse(req.params.ref);
    if (!ref.success) throw notFoundError("Donation not found.");
    const status = await service.getStatus(ref.data);
    res.set("Cache-Control", "no-store").json(status);
  });

  return router;
}
