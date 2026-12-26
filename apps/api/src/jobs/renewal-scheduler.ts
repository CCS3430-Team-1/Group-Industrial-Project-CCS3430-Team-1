import type { SubscriptionService } from "../modules/subscriptions/subscription.service.js";
import { startRepeatingJob, type RepeatingJob } from "./repeat.js";

/** Hourly by default. A run charges only what is due, at most once a day per subscription. */
export const RENEWAL_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Runs the renewal job in the API process (ADR 0001): shortly after start-up,
 * then every hour, so a missed hour (restart, deploy) delays charges by an
 * hour at most.
 */
export function startRenewalScheduler(
  subscriptions: SubscriptionService,
  options: { intervalMs?: number; firstRunMs?: number } = {},
): RepeatingJob {
  const run = async () => {
    const summary = await subscriptions.runRenewals();
    if (summary.expired || summary.paid || summary.declined || summary.unknown || summary.stopped) {
      console.log(
        `Renewals: ${summary.paid} paid, ${summary.declined} declined, ${summary.unknown} unknown, ` +
          `${summary.expired} expired${summary.stopped ? ", stopped early" : ""}.`,
      );
    }
  };

  return startRepeatingJob("Renewal", run, {
    firstRunMs: options.firstRunMs ?? 30_000,
    intervalMs: options.intervalMs ?? RENEWAL_INTERVAL_MS,
  });
}
