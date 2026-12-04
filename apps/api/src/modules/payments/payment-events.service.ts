import { ApiError } from "../../http/errors.js";
import type { PaymentProvider } from "../../providers/payment-provider.js";
import type { EventOutcome, PaidDonation, PaymentRepository } from "./payment.types.js";

/**
 * Told about every donation that becomes PAID, after the change is saved.
 * The API sends the donor confirmation (with the cancel link for a new
 * monthly donation) and the WE LEAD notification from here
 * (`modules/emails/paid-emails.ts`). Errors are logged, never passed back to
 * the provider.
 */
export type PaidListener = (paid: PaidDonation) => Promise<void> | void;

/** Calls the listener, logging (not throwing) its errors. */
export async function notifyPaid(listener: PaidListener, paid: PaidDonation): Promise<void> {
  try {
    await listener(paid);
  } catch (err) {
    console.error(`Handling paid donation ${paid.ref} failed:`, err);
  }
}

export const invalidEvent = () =>
  new ApiError(400, "INVALID_EVENT", "The event does not match a transaction at the payment provider.");

const providerUnavailable = (cause: unknown) =>
  new ApiError(500, "PROVIDER_ERROR", "The payment service could not be reached. Please retry.", undefined, { cause });

/**
 * Payment webhooks (operation `receiveVivaWebhook`). Nothing in a
 * notification is trusted: the transaction is fetched from the provider and
 * its order code, status and amount decide what happens.
 *
 * Reply rules, because any non-2xx makes Viva retry hourly for a day:
 * - stored, repeated, ignored type, or not one of our donations: 200;
 * - not a notification, or no such transaction at the provider: 400 (a forgery, or a mistake);
 * - provider unreachable or database error: 500, so the provider retries later.
 */
export class PaymentEventService {
  constructor(
    private readonly repo: PaymentRepository,
    private readonly provider: PaymentProvider,
    private readonly onPaid: PaidListener = () => {},
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The key the provider expects when it checks the webhook URL. */
  async verificationKey(): Promise<string> {
    try {
      return await this.provider.webhookVerificationKey();
    } catch (cause) {
      throw providerUnavailable(cause);
    }
  }

  async handle(body: unknown, rawBody: string | undefined): Promise<EventOutcome | { outcome: "IGNORED" }> {
    const notification = this.provider.parseNotification(body, rawBody);
    if (notification.kind === "IGNORED") return { outcome: "IGNORED" };

    const { eventType, orderCode, transactionId } = notification;
    if (await this.repo.isEventRecorded(eventType, orderCode, transactionId)) return { outcome: "DUPLICATE" };

    let transaction;
    try {
      transaction = await this.provider.getTransaction(transactionId);
    } catch (cause) {
      throw providerUnavailable(cause);
    }
    if (!transaction || transaction.orderCode !== orderCode) {
      console.warn(`Rejected payment event ${eventType} for order ${orderCode}: no such transaction at the provider.`);
      throw invalidEvent();
    }

    const result = await this.repo.recordEvent({ notification, transaction }, this.now());

    if (result.outcome === "PAID") {
      await notifyPaid(this.onPaid, result.paid);
    } else if (result.outcome === "UNCHANGED") {
      console.warn(`Payment event ${eventType} for order ${orderCode} changed nothing: ${result.reason}.`);
    }
    return result;
  }
}
