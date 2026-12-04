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
 * Boundary between the API and the payment provider (ADR 0001, section 3).
 * All provider-specific code lives behind this interface; the Viva
 * implementation goes in `providers/viva` (T11, #22).
 */
export interface PaymentProvider {
  /** Creates a payment order. Throws if the provider cannot be reached or refuses the order. */
  createOrder(request: CheckoutRequest): Promise<CheckoutOrder>;
}
