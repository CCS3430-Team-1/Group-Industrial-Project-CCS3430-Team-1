import { Router } from "express";
import { paymentReturnSchema } from "../donations/donation.schema.js";
import type { DonationService } from "../donations/donation.service.js";

/**
 * Hosted checkout return (tag `Payments` in the contract). The provider's
 * success and failure URLs point at the public app's result page, which
 * posts the order code from the URL here. The webhook endpoints come in T12.
 */
export function paymentRoutes(donations: DonationService): Router {
  const router = Router();

  // handlePaymentReturn
  router.post("/payments/return", async (req, res) => {
    const input = paymentReturnSchema.parse(req.body);
    const status = await donations.handleReturn(input);
    res.set("Cache-Control", "no-store").json(status);
  });

  return router;
}
