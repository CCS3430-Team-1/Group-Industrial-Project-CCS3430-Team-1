import type { PrismaClient } from "@prisma/client";
import type {
  DonationRepository,
  DonationStatus,
  DonationSummary,
  DonationType,
  NewPendingDonation,
} from "./donation.types.js";
import { CURRENCY } from "./donation.types.js";

const summarySelect = {
  id: true,
  publicRef: true,
  amountCents: true,
  currency: true,
  type: true,
  status: true,
} as const;

type SummaryRow = {
  id: string;
  publicRef: string;
  amountCents: number;
  currency: string;
  type: string;
  status: string;
};

const toSummary = (row: SummaryRow): DonationSummary => ({
  ...row,
  type: row.type as DonationType,
  status: row.status as DonationStatus,
});

export class PrismaDonationRepository implements DonationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createPending(input: NewPendingDonation): Promise<DonationSummary> {
    const { donor } = input;

    return this.prisma.$transaction(async (tx) => {
      // One donor per e-mail, matched case-insensitively (donors_email_lower_idx).
      // ON CONFLICT keeps two simultaneous donations from the same person safe.
      // The latest name wins. An opt-in is never withdrawn by an unticked box
      // (withdrawal is an unsubscribe), and the first opt-in's time and
      // consent version are kept.
      const rows = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO donors (full_name, email, newsletter_opt_in, opt_in_at, consent_text_version)
        VALUES (
          ${donor.fullName},
          ${donor.email},
          ${donor.newsletterOptIn}::boolean,
          CASE WHEN ${donor.newsletterOptIn}::boolean THEN now() END,
          CASE WHEN ${donor.newsletterOptIn}::boolean THEN ${donor.consentTextVersion}::text END
        )
        ON CONFLICT ((lower(email))) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          newsletter_opt_in = donors.newsletter_opt_in OR EXCLUDED.newsletter_opt_in,
          opt_in_at = CASE WHEN donors.newsletter_opt_in THEN donors.opt_in_at ELSE EXCLUDED.opt_in_at END,
          consent_text_version = CASE WHEN donors.newsletter_opt_in
            THEN donors.consent_text_version ELSE EXCLUDED.consent_text_version END
        RETURNING id::text AS id
      `;
      const donorId = rows[0]?.id;
      if (!donorId) throw new Error("Donor upsert returned no row.");

      const donation = await tx.donation.create({
        data: {
          publicRef: input.publicRef,
          donorId,
          amountCents: input.amountCents,
          currency: CURRENCY,
          type: input.type,
          status: "PENDING",
          providerOrderCode: input.placeholderOrderCode,
          locale: input.locale,
        },
        select: summarySelect,
      });
      return toSummary(donation);
    });
  }

  async attachOrder(donationId: string, orderCode: string): Promise<void> {
    await this.prisma.donation.update({
      where: { id: donationId },
      data: { providerOrderCode: orderCode },
    });
  }

  async findByRef(publicRef: string): Promise<DonationSummary | null> {
    const row = await this.prisma.donation.findUnique({
      where: { publicRef },
      select: summarySelect,
    });
    return row ? toSummary(row) : null;
  }

  async findByOrderCode(orderCode: string): Promise<DonationSummary | null> {
    const row = await this.prisma.donation.findUnique({
      where: { providerOrderCode: orderCode },
      select: summarySelect,
    });
    return row ? toSummary(row) : null;
  }

  async cancelIfPending(orderCode: string): Promise<DonationSummary | null> {
    await this.prisma.donation.updateMany({
      where: { providerOrderCode: orderCode, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    return this.findByOrderCode(orderCode);
  }
}
