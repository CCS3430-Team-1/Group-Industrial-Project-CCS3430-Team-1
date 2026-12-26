import type { Prisma, PrismaClient } from "@prisma/client";
import { escapeLike } from "../../db.js";
import type { DonationStatus, DonationType } from "../donations/donation.types.js";
import { cancelSubscriptionById } from "../subscriptions/cancel.js";
import type { DonationFilters } from "./admin.schema.js";

/** `AdminDonation` in the contract, with dates not yet turned into text. */
export interface AdminDonationRow {
  ref: string;
  createdAt: Date;
  paidAt: Date | null;
  fullName: string;
  email: string;
  amountCents: number;
  type: DonationType;
  status: DonationStatus;
  newsletterOptIn: boolean;
}

/** `OptIn` in the contract, with the date not yet turned into text. */
export interface OptInRow {
  fullName: string;
  email: string;
  optInAt: Date;
}

/** `AdminSubscription` in the contract, with dates not yet turned into text. */
export interface SubscriptionRow {
  id: string;
  fullName: string;
  email: string;
  amountCents: number;
  startedAt: Date;
  nextChargeOn: Date | null;
}

export interface Slice {
  skip: number;
  take: number;
}

/** Donor data for managers. Lists are newest first; no slice means every row. */
export interface AdminRepository {
  countDonations(filters: DonationFilters): Promise<number>;
  findDonations(filters: DonationFilters, slice?: Slice): Promise<AdminDonationRow[]>;
  countOptIns(q?: string): Promise<number>;
  findOptIns(q?: string, slice?: Slice): Promise<OptInRow[]>;
  /** Withdraws the consent of the donor with this e-mail, in any case. Does nothing if there is none. */
  withdrawOptIn(email: string): Promise<void>;
  /** Running monthly donations only. */
  countSubscriptions(q?: string): Promise<number>;
  findSubscriptions(q?: string, slice?: Slice): Promise<SubscriptionRow[]>;
  /** Stops a monthly donation (idempotent). False if there is none with this id. */
  cancelSubscription(id: string, now: Date): Promise<boolean>;
}

/** Donors whose name or e-mail contains `q`, in any case. */
function donorMatches(q: string | undefined): Prisma.DonorWhereInput {
  if (!q) return {};
  const contains = { contains: escapeLike(q), mode: "insensitive" } as const;
  return { OR: [{ fullName: contains }, { email: contains }] };
}

function donationWhere({ status, type, from, to, q }: DonationFilters): Prisma.DonationWhereInput {
  return {
    status,
    type,
    createdAt: {
      gte: from ? startOfDay(from) : undefined,
      // `to` is inclusive: everything before the next day starts.
      lt: to ? startOfDay(to, 1) : undefined,
    },
    donor: donorMatches(q),
  };
}

/** Start of a `yyyy-mm-dd` day in UTC, like every date in the API (ADR 0001). */
export function startOfDay(date: string, plusDays = 0): Date {
  const start = new Date(`${date}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() + plusDays);
  return start;
}

/**
 * Donors who ticked the box and have paid at least once. Anyone can send the
 * form with somebody else's e-mail; a payment makes that unlikely. Every
 * opt-in is saved with its time; a row without one is no proof of consent.
 */
const optInWhere = (q?: string): Prisma.DonorWhereInput => ({
  newsletterOptIn: true,
  optInAt: { not: null },
  donations: { some: { status: "PAID" } },
  ...donorMatches(q),
});

const runningWhere = (q?: string): Prisma.SubscriptionWhereInput => ({ status: "active", donor: donorMatches(q) });

export class PrismaAdminRepository implements AdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  countDonations(filters: DonationFilters): Promise<number> {
    return this.prisma.donation.count({ where: donationWhere(filters) });
  }

  async findDonations(filters: DonationFilters, slice?: Slice): Promise<AdminDonationRow[]> {
    const rows = await this.prisma.donation.findMany({
      where: donationWhere(filters),
      // The id settles ties, so no row is repeated or skipped between pages.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        publicRef: true,
        createdAt: true,
        paidAt: true,
        amountCents: true,
        type: true,
        status: true,
        donor: { select: { fullName: true, email: true, newsletterOptIn: true } },
      },
      ...slice,
    });
    return rows.map(({ publicRef, donor, type, status, ...row }) => ({
      ref: publicRef,
      ...row,
      ...donor,
      type: type as DonationType,
      status: status as DonationStatus,
    }));
  }

  countOptIns(q?: string): Promise<number> {
    return this.prisma.donor.count({ where: optInWhere(q) });
  }

  async findOptIns(q?: string, slice?: Slice): Promise<OptInRow[]> {
    const rows = await this.prisma.donor.findMany({
      where: optInWhere(q),
      orderBy: [{ optInAt: "desc" }, { id: "desc" }],
      select: { fullName: true, email: true, optInAt: true },
      ...slice,
    });
    return rows.flatMap(({ optInAt, ...row }) => (optInAt ? [{ ...row, optInAt }] : []));
  }

  async withdrawOptIn(email: string): Promise<void> {
    // lower() like the unique index: a case-insensitive Prisma filter would treat `_` as a wildcard.
    await this.prisma.$executeRaw`
      UPDATE donors
      SET newsletter_opt_in = false, opt_in_at = NULL, consent_text_version = NULL, updated_at = now()
      WHERE lower(email) = lower(${email}) AND newsletter_opt_in`;
  }

  countSubscriptions(q?: string): Promise<number> {
    return this.prisma.subscription.count({ where: runningWhere(q) });
  }

  async findSubscriptions(q?: string, slice?: Slice): Promise<SubscriptionRow[]> {
    const rows = await this.prisma.subscription.findMany({
      where: runningWhere(q),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        amountCents: true,
        createdAt: true,
        nextChargeOn: true,
        donor: { select: { fullName: true, email: true } },
      },
      ...slice,
    });
    return rows.map(({ donor, createdAt, ...row }) => ({ ...row, ...donor, startedAt: createdAt }));
  }

  async cancelSubscription(id: string, now: Date): Promise<boolean> {
    return (await cancelSubscriptionById(this.prisma, id, now)) !== null;
  }
}
