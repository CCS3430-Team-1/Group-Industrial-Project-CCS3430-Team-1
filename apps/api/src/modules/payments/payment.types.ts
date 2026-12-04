import type { PaymentNotification, ProviderTransaction } from "../../providers/payment-provider.js";
import type { DonationType, Locale } from "../donations/donation.types.js";

/** Subscription statuses (`subscriptions.status`). */
export const SUBSCRIPTION_STATUSES = ["active", "cancelled", "failed"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/**
 * Renewal donations are created before Viva knows about them, so their
 * `provider_order_code` (NOT NULL, unique) holds `renewal:<subscription id>:<day>`.
 * The key also stops a subscription from being charged twice on one day.
 */
export const RENEWAL_ORDER_PREFIX = "renewal:";

export type ActionableNotification = Extract<PaymentNotification, { kind: "PAYMENT_CREATED" | "PAYMENT_FAILED" }>;

/** A notification together with the transaction fetched from the provider to check it. */
export interface VerifiedPaymentEvent {
  notification: ActionableNotification;
  transaction: ProviderTransaction;
}

/** A donation that has just become PAID (reported once per donation). */
export interface PaidDonation {
  donationId: string;
  ref: string;
  type: DonationType;
  amountCents: number;
  currency: string;
  paidAt: Date;
  /** The donor's language (from the donation form; a renewal keeps the first donation's). */
  locale: Locale;
  /** For the confirmation and WE LEAD notification e-mails. */
  donor: { fullName: string; email: string };
  /** A later month of a monthly donation, charged by the renewal job. */
  renewal: boolean;
  subscription: {
    id: string;
    nextChargeOn: Date | null;
    /**
     * Only when this payment started the subscription: the token for the
     * donor's cancel link. It is stored hashed, so this is the one chance to
     * put it in the confirmation e-mail.
     */
    cancelToken: string | null;
  } | null;
}

export type EventOutcome =
  /** Not one of our donations (e.g. another sale on the same Viva account). Not stored. */
  | { outcome: "UNMATCHED" }
  /** Already stored: a repeated notification. */
  | { outcome: "DUPLICATE" }
  | { outcome: "PAID"; paid: PaidDonation }
  | { outcome: "FAILED" }
  /** Stored, but the donation was not changed; `reason` says why. */
  | { outcome: "UNCHANGED"; reason: string };

/** A renewal donation saved as PENDING, ready to be charged. */
export interface StartedRenewal {
  donationId: string;
  ref: string;
  subscriptionId: string;
  amountCents: number;
  locale: Locale;
  initialTransactionId: string;
}

/** Donation and subscription changes driven by payments: webhooks, renewals, cancellation. */
export interface PaymentRepository {
  isEventRecorded(eventType: string, orderCode: string, transactionId: string): Promise<boolean>;
  /**
   * Stores the event once (per order code, event type and transaction) and
   * applies it to the donation, in one database transaction.
   */
  recordEvent(event: VerifiedPaymentEvent, now: Date): Promise<EventOutcome>;

  /** Active subscriptions whose next charge is due on or before `today`. */
  dueSubscriptionIds(today: Date, limit: number): Promise<string[]>;
  /**
   * Saves a PENDING renewal donation for the subscription, if it is still
   * active, due, has no renewal waiting for a result, and was not tried on
   * the day of `now`. Returns null otherwise.
   */
  startRenewal(subscriptionId: string, ref: string, now: Date): Promise<StartedRenewal | null>;
  /** The renewal was charged: PAID, and the subscription moves to next month. Null if it was already PAID. */
  completeRenewal(donationId: string, transactionId: string, now: Date): Promise<PaidDonation | null>;
  /** The renewal was declined: FAILED, and the subscription is retried or stopped. */
  failRenewal(donationId: string, transactionId: string | null, now: Date): Promise<void>;
  /** Removes a PENDING renewal that was never sent to the provider. */
  discardRenewal(donationId: string): Promise<void>;
  /** Treats PENDING renewals created before `createdBefore` as declined. Returns how many. */
  expireStaleRenewals(createdBefore: Date, now: Date): Promise<number>;

  /** Cancels the subscription with this cancel-token hash (idempotent). Null if there is none. */
  cancelSubscription(tokenHash: string, now: Date): Promise<{ cancelledAt: Date } | null>;
}
