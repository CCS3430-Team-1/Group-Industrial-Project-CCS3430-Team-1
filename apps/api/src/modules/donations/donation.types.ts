export const LOCALES = ["en", "el"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const DONATION_TYPES = ["ONE_OFF", "MONTHLY"] as const;
export type DonationType = (typeof DONATION_TYPES)[number];

export const DONATION_STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED"] as const;
export type DonationStatus = (typeof DONATION_STATUSES)[number];

/** Amount limits in euro cents (5 to 10,000 EUR), as in the OpenAPI contract. */
export const MIN_AMOUNT_CENTS = 500;
export const MAX_AMOUNT_CENTS = 1_000_000;

export const CURRENCY = "EUR";

/**
 * Version of the newsletter opt-in wording shown on the donation form
 * ("Keep me updated about WE LEAD's news and programs."). Stored with each
 * opt-in as proof of what the donor agreed to; bump it when the text changes.
 */
export const NEWSLETTER_CONSENT_VERSION = "v1.0";

/** What the repository needs to save a new pending donation and its donor. */
export interface NewPendingDonation {
  publicRef: string;
  /**
   * `provider_order_code` is NOT NULL and unique, but the provider order is
   * created after the donation is saved. This placeholder (`pending:<ref>`)
   * holds the slot until `attachOrder` writes the real code.
   */
  placeholderOrderCode: string;
  amountCents: number;
  type: DonationType;
  locale: Locale;
  donor: {
    fullName: string;
    email: string;
    newsletterOptIn: boolean;
    consentTextVersion: string;
  };
}

/** The public, non-personal view of a donation. */
export interface DonationSummary {
  id: string;
  publicRef: string;
  amountCents: number;
  currency: string;
  type: DonationType;
  status: DonationStatus;
}

export interface DonationRepository {
  /** Saves (or updates) the donor by e-mail, case-insensitively, and inserts a PENDING donation. */
  createPending(input: NewPendingDonation): Promise<DonationSummary>;
  /** Replaces the placeholder order code with the provider's real one. */
  attachOrder(donationId: string, orderCode: string): Promise<void>;
  findByRef(publicRef: string): Promise<DonationSummary | null>;
  findByOrderCode(orderCode: string): Promise<DonationSummary | null>;
  /**
   * Sets the donation with this order code to CANCELLED, but only while it is
   * still PENDING, in one atomic update, so a payment confirmed meanwhile is
   * never overwritten. Returns the donation as it is afterwards, or null if
   * no donation has this order code.
   */
  cancelIfPending(orderCode: string): Promise<DonationSummary | null>;
}
