export type DonationStatus = "PAID" | "PENDING" | "FAILED";

export type DonationType = "Monthly" | "One-off";

export type PaymentMethod = "Card" | "Bank transfer" | "SEPA Direct Debit";

export interface Donation {
  id: string;
  reference: string;
  date: string;
  donorName: string;
  donorEmail: string;
  type: DonationType;
  method: PaymentMethod;
  amount: number;
  status: DonationStatus;
  newsletterOptIn: boolean;
  note?: string;
}
