import { z } from "zod";

/** Request body of `POST /subscriptions/cancel`. Mirrors `SubscriptionCancel` in the contract. */
export const subscriptionCancelSchema = z.strictObject({
  token: z
    .string({ error: (issue) => (issue.input === undefined ? "Required." : "Must be text.") })
    .min(32, { error: "Must be the token from the cancel link." })
    .max(128, { error: "Must be the token from the cancel link." }),
});
