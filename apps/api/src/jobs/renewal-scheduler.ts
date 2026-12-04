import type { SubscriptionService } from "../modules/subscriptions/subscription.service.js";

export interface RenewalScheduler {
  stop(): void;
}

/** Hourly by default. A run charges only what is due, at most once a day per subscription. */
export const RENEWAL_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Runs the renewal job in the API process (ADR 0001): shortly after start-up,
 * then every hour, so a missed hour (restart, deploy) delays charges by an
 * hour at most. Runs never overlap.
 */
export function startRenewalScheduler(
  subscriptions: SubscriptionService,
  options: { intervalMs?: number; firstRunMs?: number } = {},
): RenewalScheduler {
  let running = false;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await subscriptions.runRenewals();
      if (summary.expired || summary.paid || summary.declined || summary.unknown || summary.stopped) {
        console.log(
          `Renewals: ${summary.paid} paid, ${summary.declined} declined, ${summary.unknown} unknown, ` +
            `${summary.expired} expired${summary.stopped ? ", stopped early" : ""}.`,
        );
      }
    } catch (err) {
      console.error("Renewal run failed:", err);
    } finally {
      running = false;
    }
  };

  const first = setTimeout(() => void run(), options.firstRunMs ?? 30_000);
  const timer = setInterval(() => void run(), options.intervalMs ?? RENEWAL_INTERVAL_MS);
  first.unref();
  timer.unref();

  return {
    stop() {
      clearTimeout(first);
      clearInterval(timer);
    },
  };
}
