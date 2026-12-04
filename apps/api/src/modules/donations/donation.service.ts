import { randomBytes } from "node:crypto";
import { ApiError, notFoundError } from "../../http/errors.js";
import type { PaymentProvider } from "../../providers/payment-provider.js";
import type { DonationCreateInput, PaymentReturnInput } from "./donation.schema.js";
import {
  CURRENCY,
  NEWSLETTER_CONSENT_VERSION,
  type DonationRepository,
  type DonationStatus,
  type DonationSummary,
  type DonationType,
} from "./donation.types.js";

/** `DonationCheckout` in the contract. */
export interface DonationCheckout {
  ref: string;
  status: DonationStatus;
  checkoutUrl: string;
}

/** `DonationStatusView` in the contract. */
export interface DonationStatusView {
  ref: string;
  status: DonationStatus;
  type: DonationType;
  amountCents: number;
  currency: string;
}

/** Random public reference, e.g. `d_8fK2xQ9mLp3TbW1z` (18 characters, 96 random bits). */
export function newDonationRef(): string {
  return `d_${randomBytes(12).toString("base64url")}`;
}

export class DonationService {
  constructor(
    private readonly donations: DonationRepository,
    private readonly payments: PaymentProvider,
    private readonly newRef: () => string = newDonationRef,
  ) {}

  /**
   * Saves a PENDING donation, then asks the payment provider for a checkout.
   * The donation is saved first so that a provider failure still leaves a
   * record (it stays PENDING, as the contract's 502 response says).
   */
  async create(input: DonationCreateInput): Promise<DonationCheckout> {
    const ref = this.newRef();

    const donation = await this.donations.createPending({
      publicRef: ref,
      placeholderOrderCode: `pending:${ref}`,
      amountCents: input.amountCents,
      type: input.type,
      locale: input.locale,
      donor: {
        fullName: input.fullName,
        email: input.email,
        newsletterOptIn: input.newsletterOptIn,
        consentTextVersion: NEWSLETTER_CONSENT_VERSION,
      },
    });

    let order;
    try {
      order = await this.payments.createOrder({
        ref,
        amountCents: input.amountCents,
        type: input.type,
        fullName: input.fullName,
        email: input.email,
        locale: input.locale,
      });
    } catch (cause) {
      throw new ApiError(
        502,
        "PROVIDER_ERROR",
        "The payment service is not available. Please try again.",
        undefined,
        { cause },
      );
    }

    await this.donations.attachOrder(donation.id, order.orderCode);

    return { ref, status: donation.status, checkoutUrl: order.checkoutUrl };
  }

  async getStatus(ref: string): Promise<DonationStatusView> {
    const donation = await this.donations.findByRef(ref);
    if (!donation) throw notFoundError("Donation not found.");
    return toStatusView(donation);
  }

  /**
   * The donor came back from the hosted checkout. `failure` (they cancelled
   * or gave up) turns a still-PENDING donation into CANCELLED. `success`
   * changes nothing: only the provider's confirmed payment event marks a
   * donation PAID (T12), so the result page polls the status until it is final.
   */
  async handleReturn(input: PaymentReturnInput): Promise<DonationStatusView> {
    const donation =
      input.result === "failure"
        ? await this.donations.cancelIfPending(input.orderCode)
        : await this.donations.findByOrderCode(input.orderCode);
    if (!donation) throw notFoundError("Donation not found.");
    return toStatusView(donation);
  }
}

function toStatusView(donation: DonationSummary): DonationStatusView {
  return {
    ref: donation.publicRef,
    status: donation.status,
    type: donation.type,
    amountCents: donation.amountCents,
    currency: CURRENCY,
  };
}
