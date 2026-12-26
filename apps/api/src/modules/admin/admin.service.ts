import { toCsv } from "../../http/csv.js";
import { notFoundError } from "../../http/errors.js";
import { isoDay } from "../subscriptions/schedule.js";
import type { AdminDonationRow, AdminRepository, OptInRow, Slice, SubscriptionRow } from "./admin.repository.js";
import type { DonationFilters } from "./admin.schema.js";

export interface Paging {
  page: number;
  pageSize: number;
}

/** `DonationPage`, `OptInPage` and `AdminSubscriptionPage` in the contract. */
export interface Page<T> extends Paging {
  items: T[];
  total: number;
}

const DONATION_COLUMNS = [
  "ref",
  "createdAt",
  "paidAt",
  "fullName",
  "email",
  "amountCents",
  "type",
  "status",
  "newsletterOptIn",
] as const;

const OPT_IN_COLUMNS = ["fullName", "email", "optInAt"] as const;

const toAdminDonation = (row: AdminDonationRow) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  paidAt: row.paidAt?.toISOString() ?? null,
});

const toOptIn = (row: OptInRow) => ({ ...row, optInAt: row.optInAt.toISOString() });

const toAdminSubscription = (row: SubscriptionRow) => ({
  ...row,
  startedAt: row.startedAt.toISOString(),
  nextChargeOn: row.nextChargeOn && isoDay(row.nextChargeOn),
});

export type AdminDonation = ReturnType<typeof toAdminDonation>;
export type OptIn = ReturnType<typeof toOptIn>;
export type AdminSubscription = ReturnType<typeof toAdminSubscription>;

/** Donor data for managers: donations, newsletter opt-ins, their CSV exports, and running monthly donations. */
export class AdminService {
  constructor(private readonly repository: AdminRepository) {}

  async listDonations({ page, pageSize, ...filters }: DonationFilters & Paging): Promise<Page<AdminDonation>> {
    const total = await this.repository.countDonations(filters);
    const rows = await readPage({ page, pageSize }, total, (slice) => this.repository.findDonations(filters, slice));
    return { items: rows.map(toAdminDonation), page, pageSize, total };
  }

  async exportDonations(filters: DonationFilters): Promise<string> {
    return toCsv(DONATION_COLUMNS, (await this.repository.findDonations(filters)).map(toAdminDonation));
  }

  async listOptIns({ page, pageSize, q }: Paging & { q?: string }): Promise<Page<OptIn>> {
    const total = await this.repository.countOptIns(q);
    const rows = await readPage({ page, pageSize }, total, (slice) => this.repository.findOptIns(q, slice));
    return { items: rows.map(toOptIn), page, pageSize, total };
  }

  async exportOptIns(): Promise<string> {
    return toCsv(OPT_IN_COLUMNS, (await this.repository.findOptIns()).map(toOptIn));
  }

  withdrawOptIn(email: string): Promise<void> {
    return this.repository.withdrawOptIn(email);
  }

  async listSubscriptions({ page, pageSize, q }: Paging & { q?: string }): Promise<Page<AdminSubscription>> {
    const total = await this.repository.countSubscriptions(q);
    const rows = await readPage({ page, pageSize }, total, (slice) => this.repository.findSubscriptions(q, slice));
    return { items: rows.map(toAdminSubscription), page, pageSize, total };
  }

  async cancelSubscription(id: string): Promise<void> {
    if (!(await this.repository.cancelSubscription(id, new Date()))) {
      throw notFoundError("There is no monthly donation with this id.");
    }
  }
}

/** A page past the end is empty, without asking the database for a huge offset. */
async function readPage<T>({ page, pageSize }: Paging, total: number, read: (slice: Slice) => Promise<T[]>): Promise<T[]> {
  const skip = (page - 1) * pageSize;
  return skip < total ? read({ skip, take: pageSize }) : [];
}
