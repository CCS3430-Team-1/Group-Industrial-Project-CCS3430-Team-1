import { notFoundError } from "../../http/errors.js";
import { ChargeNotSentError, type PaymentProvider } from "../../providers/payment-provider.js";
import { newDonationRef } from "../donations/donation.service.js";
import { notifyPaid, type PaidListener } from "../payments/payment-events.service.js";
import type { PaymentRepository } from "../payments/payment.types.js";
import { hashCancelToken } from "./cancel-token.js";
import { STALE_RENEWAL_MS, utcDay } from "./schedule.js";

/** `SubscriptionCancelled` in the contract. */
export interface SubscriptionCancelled {
  status: "CANCELLED";
  cancelledAt: string;
}

export interface RenewalRunSummary {
  /** Stale renewals treated as declined. */
  expired: number;
  paid: number;
  declined: number;
  /** Charges whose outcome is unknown; they wait for a webhook. */
  unknown: number;
  /** True when the provider refused our credentials and the run stopped. */
  stopped: boolean;
}

/** How many subscriptions one run charges at most; the rest wait for the next run. */
const BATCH_SIZE = 200;

/**
 * Monthly donations after the first payment: self-service cancellation and
 * the renewal job (ADR 0001, section 3: Viva does not schedule charges, the
 * API charges each due subscription from its first transaction).
 */
export class SubscriptionService {
  constructor(
    private readonly repo: PaymentRepository,
    private readonly provider: PaymentProvider,
    private readonly onPaid: PaidListener = () => {},
    private readonly newRef: () => string = newDonationRef,
  ) {}

  /** Cancels with the token from the donor's cancel link. Cancelling again returns the first time. */
  async cancel(token: string, now = new Date()): Promise<SubscriptionCancelled> {
    const result = await this.repo.cancelSubscription(hashCancelToken(token), now);
    if (!result) throw notFoundError("Subscription not found.");
    return { status: "CANCELLED", cancelledAt: result.cancelledAt.toISOString() };
  }

  /**
   * Charges every subscription due today. Safe to run as often as wanted,
   * and from two places at once: each subscription is charged at most once a
   * day, and never while an earlier charge still waits for its result.
   *
   * - Paid: the renewal donation is PAID and the next charge is next month.
   * - Declined: FAILED, and retried after 3 and 7 days; the third decline in a
   *   row stops the subscription (`failed`).
   * - Outcome unknown (timeout, provider error): the donation stays PENDING
   *   until a webhook settles it, or is treated as declined after 48 hours.
   * - Our credentials refused: nothing was charged, the donation is removed
   *   and the run stops.
   */
  async runRenewals(now = new Date()): Promise<RenewalRunSummary> {
    const today = utcDay(now);
    const summary: RenewalRunSummary = { expired: 0, paid: 0, declined: 0, unknown: 0, stopped: false };

    summary.expired = await this.repo.expireStaleRenewals(new Date(now.getTime() - STALE_RENEWAL_MS), now);

    for (const subscriptionId of await this.repo.dueSubscriptionIds(today, BATCH_SIZE)) {
      const renewal = await this.repo.startRenewal(subscriptionId, this.newRef(), now);
      if (!renewal) continue;

      let result;
      try {
        result = await this.provider.chargeRecurring({
          initialTransactionId: renewal.initialTransactionId,
          amountCents: renewal.amountCents,
          ref: renewal.ref,
          locale: renewal.locale,
        });
      } catch (err) {
        if (err instanceof ChargeNotSentError) {
          await this.repo.discardRenewal(renewal.donationId);
          console.error(`Renewals stopped, nothing was charged: ${err.message}`);
          summary.stopped = true;
          break;
        }
        console.error(`Renewal ${renewal.ref}: outcome unknown, waiting for the provider's webhook.`, err);
        summary.unknown += 1;
        continue;
      }

      if (result.outcome === "PAID") {
        const paid = await this.repo.completeRenewal(renewal.donationId, result.transactionId, now);
        if (paid) await notifyPaid(this.onPaid, paid);
        summary.paid += 1;
      } else {
        await this.repo.failRenewal(renewal.donationId, result.transactionId, now);
        console.warn(`Renewal ${renewal.ref} declined: ${result.reason}`);
        summary.declined += 1;
      }
    }
    return summary;
  }
}
