import { Router, type Request } from "express";
import { rawBodyOf } from "../../http/raw-body.js";
import { paymentReturnSchema } from "../donations/donation.schema.js";
import type { DonationService } from "../donations/donation.service.js";
import type { PaymentEventService } from "./payment-events.service.js";

/**
 * Hosted checkout return and the provider's webhooks (tag `Payments` in the
 * contract). The provider's success and failure URLs point at the public
 * app's result page, which posts the order code from the URL here.
 */
export function paymentRoutes(donations: DonationService, events: PaymentEventService): Router {
  const router = Router();

  // handlePaymentReturn
  router.post("/payments/return", async (req, res) => {
    const input = paymentReturnSchema.parse(req.body);
    const status = await donations.handleReturn(input);
    res.set("Cache-Control", "no-store").json(status);
  });

  // verifyVivaWebhook: Viva calls this when the webhook is registered.
  router.get("/webhooks/viva", async (_req, res) => {
    const key = await events.verificationKey();
    res.set("Cache-Control", "no-store").json({ Key: key });
  });

  // receiveVivaWebhook
  router.post("/webhooks/viva", async (req: Request, res) => {
    await events.handle(req.body, rawBodyOf(req));
    res.status(200).end();
  });

  return router;
}
