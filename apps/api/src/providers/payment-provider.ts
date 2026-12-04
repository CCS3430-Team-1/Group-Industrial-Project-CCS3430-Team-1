import type { DonationType, Locale } from "../modules/donations/donation.types.js";

/** What the payment provider needs to open a hosted checkout for one donation. */
export interface CheckoutRequest {
  /** Public donation reference; sent to the provider as our own transaction reference. */
  ref: string;
  amountCents: number;
  type: DonationType;
  fullName: string;
  email: string;
  locale: Locale;
}

export interface CheckoutOrder {
  /** Provider order code, stored as `donations.provider_order_code`. */
  orderCode: string;
  /** Hosted checkout page the browser is sent to. */
  checkoutUrl: string;
}

/**
 * A payment notification (webhook) as the provider sent it. Nothing in it is
 * trusted: the API fetches the transaction from the provider before acting.
 */
export type PaymentNotification =
  | {
      /** A payment was taken, or a payment attempt failed. */
      kind: "PAYMENT_CREATED" | "PAYMENT_FAILED";
      /** The provider's own event type, stored as `payment_events.event_type`. */
      eventType: string;
      transactionId: string;
      orderCode: string;
      /** The fields worth keeping for support, without card or contact details. */
      payload: Record<string, unknown>;
    }
  | { kind: "IGNORED"; eventType: string };

/** A transaction as the provider itself reports it. */
export interface ProviderTransaction {
  transactionId: string;
  orderCode: string;
  amountCents: number;
  /** ISO currency code, e.g. EUR. */
  currency: string;
  /** PAID: money taken. FAILED: declined or not completed. OTHER: anything else (refund, pending, ...). */
  status: "PAID" | "FAILED" | "OTHER";
  /** Our donation `ref`, sent with the order or the recurring charge. */
  merchantReference: string | null;
}

/** A later monthly charge, made from the first payment of the subscription. */
export interface RecurringChargeRequest {
  /** Provider transaction id of the subscription's first payment. */
  initialTransactionId: string;
  amountCents: number;
  /** `ref` of the renewal donation, sent as our transaction reference. */
  ref: string;
  locale: Locale;
}

export type RecurringChargeResult =
  | { outcome: "PAID"; transactionId: string }
  /** The provider refused the charge (card declined, expired, ...). Nothing was taken. */
  | { outcome: "DECLINED"; transactionId: string | null; reason: string };

/**
 * The provider did not attempt the charge at all, for example because our
 * credentials were refused, so nothing was taken and the donor is not at
 * fault. Any other error thrown by `chargeRecurring` means the outcome is
 * unknown: the money may or may not have been taken.
 */
export class ChargeNotSentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChargeNotSentError";
  }
}

/**
 * Boundary between the API and the payment provider (ADR 0001, section 3).
 * All provider-specific code lives behind this interface; the Viva
 * implementation is in `providers/viva`.
 */
export interface PaymentProvider {
  /** Creates a payment order. Throws if the provider cannot be reached or refuses the order. */
  createOrder(request: CheckoutRequest): Promise<CheckoutOrder>;

  /**
   * Reads a webhook body. `rawBody` is the exact text received, so large
   * numeric order codes keep every digit. Throws a ZodError (400) when the
   * body is not a notification.
   */
  parseNotification(body: unknown, rawBody: string | undefined): PaymentNotification;

  /** The key the webhook URL must return when the provider checks it. */
  webhookVerificationKey(): Promise<string>;

  /** Fetches a transaction from the provider; null if the provider does not know it. Throws if unreachable. */
  getTransaction(transactionId: string): Promise<ProviderTransaction | null>;

  /**
   * Charges a monthly donation again from its first payment. Throws
   * `ChargeNotSentError` when nothing was attempted, any other error when the
   * outcome is unknown.
   */
  chargeRecurring(request: RecurringChargeRequest): Promise<RecurringChargeResult>;
}
