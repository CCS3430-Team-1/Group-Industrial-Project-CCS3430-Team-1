import type {
  AdminDonationRow,
  AdminRepository,
  OptInRow,
  Slice,
  SubscriptionRow,
} from "../../apps/api/src/modules/admin/admin.repository.js";
import type { DonationFilters } from "../../apps/api/src/modules/admin/admin.schema.js";
import type { ContentBlockRow, ContentBlockUpdate, ContentRepository } from "../../apps/api/src/modules/content/content.service.js";
import {
  CURRENCY,
  type DonationRepository,
  type DonationSummary,
  type NewPendingDonation,
} from "../../apps/api/src/modules/donations/donation.types.js";
import type { MonthlyFigure, ReportRepository } from "../../apps/api/src/modules/reports/reports.repository.js";
import type { Period } from "../../apps/api/src/http/period.js";
import type { Data, Donation, Donor, Subscription } from "./store.js";

/** The API's database code (`Prisma…Repository`), on the demo's tables. */

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Both days inclusive, in UTC, like the API. */
const inPeriod = (when: string, { from, to }: Period) => (!from || when.slice(0, 10) >= from) && (!to || when.slice(0, 10) <= to);
const matches = (donor: Donor, q?: string) =>
  !q || [donor.fullName, donor.email].some((text) => text.toLowerCase().includes(q.toLowerCase()));
const cut = <T>(rows: T[], slice?: Slice) => (slice ? rows.slice(slice.skip, slice.skip + slice.take) : rows);

/** Stopping again keeps the first time. */
export function stop(subscription: Subscription, now: Date): string {
  subscription.cancelledAt ??= now.toISOString();
  Object.assign(subscription, { status: "cancelled", nextChargeOn: null });
  return subscription.cancelledAt;
}

export class DemoDonations implements DonationRepository {
  constructor(private readonly data: Data) {}

  async createPending({ donor: input, ...donation }: NewPendingDonation): Promise<DonationSummary> {
    const now = new Date().toISOString();
    let donor = this.data.donors.find(({ email }) => sameEmail(email, input.email));
    if (!donor) {
      donor = { id: crypto.randomUUID(), fullName: input.fullName, email: input.email, newsletterOptIn: false, optInAt: null };
      this.data.donors.push(donor);
    }
    donor.fullName = input.fullName;
    // An unticked box never takes back an earlier opt-in.
    if (input.newsletterOptIn && !donor.newsletterOptIn) Object.assign(donor, { newsletterOptIn: true, optInAt: now });

    const row: Donation = {
      id: crypto.randomUUID(),
      ref: donation.publicRef,
      donorId: donor.id,
      subscriptionId: null,
      amountCents: donation.amountCents,
      type: donation.type,
      status: "PENDING",
      orderCode: donation.placeholderOrderCode,
      locale: donation.locale,
      createdAt: now,
      paidAt: null,
    };
    this.data.donations.push(row);
    return summary(row);
  }

  async attachOrder(donationId: string, orderCode: string): Promise<void> {
    this.data.donations.find(({ id }) => id === donationId)!.orderCode = orderCode;
  }

  async findByRef(ref: string): Promise<DonationSummary | null> {
    const row = this.data.donations.find((donation) => donation.ref === ref);
    return row ? summary(row) : null;
  }

  async findByOrderCode(orderCode: string): Promise<DonationSummary | null> {
    const row = this.data.donations.find((donation) => donation.orderCode === orderCode);
    return row ? summary(row) : null;
  }

  async cancelIfPending(orderCode: string): Promise<DonationSummary | null> {
    const row = this.data.donations.find((donation) => donation.orderCode === orderCode);
    if (row?.status === "PENDING") row.status = "CANCELLED";
    return row ? summary(row) : null;
  }
}

function summary({ id, ref, amountCents, type, status }: Donation): DonationSummary {
  return { id, publicRef: ref, amountCents, currency: CURRENCY, type, status };
}

export class DemoAdmin implements AdminRepository {
  constructor(private readonly data: Data) {}

  private donor(id: string): Donor {
    return this.data.donors.find((donor) => donor.id === id)!;
  }

  async findDonations({ status, type, q, ...period }: DonationFilters, slice?: Slice): Promise<AdminDonationRow[]> {
    const rows = this.data.donations
      .filter((row) => (!status || row.status === status) && (!type || row.type === type))
      .filter((row) => inPeriod(row.createdAt, period) && matches(this.donor(row.donorId), q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return cut(rows, slice).map((row) => {
      const { fullName, email, newsletterOptIn } = this.donor(row.donorId);
      const { ref, amountCents, type, status } = row;
      const paidAt = row.paidAt ? new Date(row.paidAt) : null;
      return { ref, createdAt: new Date(row.createdAt), paidAt, amountCents, type, status, fullName, email, newsletterOptIn };
    });
  }

  async countDonations(filters: DonationFilters): Promise<number> {
    return (await this.findDonations(filters)).length;
  }

  async findOptIns(q?: string, slice?: Slice): Promise<OptInRow[]> {
    const hasPaid = (donor: Donor) => this.data.donations.some((row) => row.donorId === donor.id && row.status === "PAID");
    const rows = this.data.donors
      .filter((donor) => donor.newsletterOptIn && donor.optInAt && hasPaid(donor) && matches(donor, q))
      .sort((a, b) => b.optInAt!.localeCompare(a.optInAt!) || b.id.localeCompare(a.id));
    return cut(rows, slice).map(({ fullName, email, optInAt }) => ({ fullName, email, optInAt: new Date(optInAt!) }));
  }

  async countOptIns(q?: string): Promise<number> {
    return (await this.findOptIns(q)).length;
  }

  async withdrawOptIn(email: string): Promise<void> {
    const donor = this.data.donors.find((row) => sameEmail(row.email, email));
    if (donor) Object.assign(donor, { newsletterOptIn: false, optInAt: null });
  }

  async findSubscriptions(q?: string, slice?: Slice): Promise<SubscriptionRow[]> {
    const rows = this.data.subscriptions
      .filter((row) => row.status === "active" && matches(this.donor(row.donorId), q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return cut(rows, slice).map(({ id, donorId, amountCents, createdAt, nextChargeOn }) => {
      const { fullName, email } = this.donor(donorId);
      return { id, fullName, email, amountCents, startedAt: new Date(createdAt), nextChargeOn: nextChargeOn ? new Date(nextChargeOn) : null };
    });
  }

  async countSubscriptions(q?: string): Promise<number> {
    return (await this.findSubscriptions(q)).length;
  }

  async cancelSubscription(id: string, now: Date): Promise<boolean> {
    const subscription = this.data.subscriptions.find((row) => row.id === id);
    if (subscription) stop(subscription, now);
    return subscription !== undefined;
  }
}

export class DemoReports implements ReportRepository {
  constructor(private readonly data: Data) {}

  async monthlyFigures(period: Period): Promise<MonthlyFigure[]> {
    const figures = new Map<string, MonthlyFigure>();
    for (const { status, paidAt, type, amountCents } of this.data.donations) {
      if (status !== "PAID" || !paidAt || !inPeriod(paidAt, period)) continue;
      const month = paidAt.slice(0, 7);
      const figure = figures.get(month + type) ?? { month, type, count: 0, amountCents: 0 };
      figures.set(month + type, { ...figure, count: figure.count + 1, amountCents: figure.amountCents + amountCents });
    }
    return [...figures.values()].sort((a, b) => a.month.localeCompare(b.month) || a.type.localeCompare(b.type));
  }
}

export class DemoContent implements ContentRepository {
  constructor(private readonly data: Data) {}

  async findByLocales(locales: readonly string[]): Promise<ContentBlockRow[]> {
    return this.data.content
      .filter(({ locale }) => locales.includes(locale))
      .map((row) => ({ ...row, updatedAt: new Date(row.updatedAt) }));
  }

  async save(locale: string, blocks: readonly ContentBlockUpdate[]): Promise<void> {
    const updatedAt = new Date().toISOString();
    const others = this.data.content.filter((row) => row.locale !== locale || !blocks.some(({ key }) => key === row.key));
    this.data.content = [...others, ...blocks.map((block) => ({ ...block, locale, updatedAt }))];
  }
}
