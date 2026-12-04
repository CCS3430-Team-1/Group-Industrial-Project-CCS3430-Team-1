import { Router } from "express";
import { subscriptionCancelSchema } from "./subscription.schema.js";
import type { SubscriptionService } from "./subscription.service.js";

/** Self-service cancellation of a monthly donation (tag `Public` in the contract). */
export function subscriptionRoutes(service: SubscriptionService): Router {
  const router = Router();

  // cancelSubscription
  router.post("/subscriptions/cancel", async (req, res) => {
    const { token } = subscriptionCancelSchema.parse(req.body);
    const cancelled = await service.cancel(token);
    res.set("Cache-Control", "no-store").json(cancelled);
  });

  return router;
}
