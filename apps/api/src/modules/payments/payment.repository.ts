import type { Prisma, PrismaClient } from "@prisma/client";
import type { ProviderTransaction } from "../../providers/payment-provider.js";
import { DEFAULT_LOCALE, LOCALES, type DonationStatus, type DonationType, type Locale } from "../donations/donation.types.js";
import { hashCancelToken, newCancelToken } from "../subscriptions/cancel-token.js";
import { isoDay, nextChargeDay, retryDay, utcDay } from "../subscriptions/schedule.js";
import {
  RENEWAL_ORDER_PREFIX,
  type EventOutcome,
  type PaidDonation,
  type PaymentRepository,
  type StartedRenewal,
  type VerifiedPaymentEvent,
} from "./payment.types.js";

type Db = Prisma.TransactionClient;

const donationSelect = {
  id: true,
  publicRef: true,
  donorId: true,
  subscriptionId: true,
  amountCents: true,
  currency: true,
  type: true,
  status: true,
  providerOrderCode: true,
  providerTransactionId: true,
  locale: true,
} as const;

type DonationRow = Prisma.DonationGetPayload<{ select: typeof donationSelect }>;

const isRenewal = (donation: DonationRow) => donation.providerOrderCode.startsWith(RENEWAL_ORDER_PREFIX);

export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async isEventRecorded(eventType: string, orderCode: string, transactionId: string): Promise<boolean> {
    const event = await this.prisma.paymentEvent.findFirst({
      where: { eventType, providerOrderCode: orderCode, providerTransactionId: transactionId },
      select: { id: true },
    });
    return event !== null;
  }

  async recordEvent({ notification, transaction }: VerifiedPaymentEvent, now: Date): Promise<EventOutcome> {
    return this.prisma.$transaction(async (db) => {
      const donation = await findDonation(db, transaction);
      if (!donation) return { outcome: "UNMATCHED" };

      // payment_events_dedupe makes a repeated notification insert nothing.
      // A concurrent copy waits here for this transaction, then inserts nothing.
      const inserted = await db.$queryRaw<{ id: string }[]>`
        INSERT INTO payment_events
          (donation_id, provider_order_code, event_type, provider_transaction_id, payload, processed_at)
        VALUES (
          ${donation.id}::uuid, ${transaction.orderCode}, ${notification.eventType},
          ${transaction.transactionId}, ${JSON.stringify(notification.payload)}::jsonb, ${now}
        )
        ON CONFLICT (provider_order_code, event_type, provider_transaction_id)
          WHERE provider_transaction_id IS NOT NULL
          DO NOTHING
        RETURNING id::text AS id
      `;
      if (inserted.length === 0) return { outcome: "DUPLICATE" };

      if (notification.kind === "PAYMENT_CREATED") {
        const problem = paymentProblem(donation, transaction);
        if (problem) return { outcome: "UNCHANGED", reason: problem };
        const paid = await markPaid(db, donation, transaction.transactionId, now);
        return paid ? { outcome: "PAID", paid } : { outcome: "UNCHANGED", reason: "the donation is already PAID" };
      }

      if (transaction.status !== "FAILED") {
        return { outcome: "UNCHANGED", reason: `the provider reports the transaction as ${transaction.status}` };
      }
      const failed = await markFailed(db, donation, transaction.transactionId, now);
      return failed ? { outcome: "FAILED" } : { outcome: "UNCHANGED", reason: `the donation is already ${donation.status}` };
    });
  }

  async dueSubscriptionIds(today: Date, limit: number): Promise<string[]> {
    const rows = await this.prisma.subscription.findMany({
      where: { status: "active", nextChargeOn: { lte: utcDay(today) }, initialTransactionId: { not: null } },
      orderBy: { nextChargeOn: "asc" },
      take: limit,
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async startRenewal(subscriptionId: string, ref: string, now: Date): Promise<StartedRenewal | null> {
    const day = isoDay(now);
    const orderKey = `${RENEWAL_ORDER_PREFIX}${subscriptionId}:${day}`;
    // One statement, so a cancellation or a second job run cannot slip in
    // between the checks and the insert. The renewal keeps the language of
    // the first donation, for the text on the donor's statement.
    const rows = await this.prisma.$queryRaw<StartedRenewal[]>`
      WITH due AS (
        SELECT s.id, s.donor_id, s.amount_cents, s.currency, s.initial_transaction_id
        FROM subscriptions s
        WHERE s.id = ${subscriptionId}::uuid
          AND s.status = 'active'
          AND s.next_charge_on <= ${day}::date
          AND s.initial_transaction_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM donations p WHERE p.subscription_id = s.id AND p.status = 'PENDING'
          )
        FOR UPDATE OF s
      ), inserted AS (
        INSERT INTO donations
          (public_ref, donor_id, subscription_id, amount_cents, currency, type, status, provider_order_code, locale, created_at)
        SELECT ${ref}, due.donor_id, due.id, due.amount_cents, due.currency, 'MONTHLY', 'PENDING', ${orderKey},
          (SELECT d.locale FROM donations d WHERE d.subscription_id = due.id ORDER BY d.created_at LIMIT 1),
          ${now}
        FROM due
        ON CONFLICT (provider_order_code) DO NOTHING
        RETURNING id, public_ref, subscription_id, amount_cents, locale
      )
      SELECT
        inserted.id::text AS "donationId",
        inserted.public_ref AS "ref",
        inserted.subscription_id::text AS "subscriptionId",
        inserted.amount_cents AS "amountCents",
        COALESCE(inserted.locale, 'en') AS "locale",
        due.initial_transaction_id AS "initialTransactionId"
      FROM inserted JOIN due ON due.id = inserted.subscription_id
    `;
    const row = rows[0];
    return row ? { ...row, locale: row.locale as Locale } : null;
  }

  async completeRenewal(donationId: string, transactionId: string, now: Date): Promise<PaidDonation | null> {
    return this.prisma.$transaction(async (db) => {
      const donation = await db.donation.findUnique({ where: { id: donationId }, select: donationSelect });
      return donation ? markPaid(db, donation, transactionId, now) : null;
    });
  }

  async failRenewal(donationId: string, transactionId: string | null, now: Date): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const donation = await db.donation.findUnique({ where: { id: donationId }, select: donationSelect });
      if (donation) await markFailed(db, donation, transactionId, now);
    });
  }

  async discardRenewal(donationId: string): Promise<void> {
    await this.prisma.donation.deleteMany({
      where: { id: donationId, status: "PENDING", providerOrderCode: { startsWith: RENEWAL_ORDER_PREFIX } },
    });
  }

  async expireStaleRenewals(createdBefore: Date, now: Date): Promise<number> {
    const stale = await this.prisma.donation.findMany({
      where: { status: "PENDING", providerOrderCode: { startsWith: RENEWAL_ORDER_PREFIX }, createdAt: { lt: createdBefore } },
      select: { id: true },
    });
    for (const { id } of stale) await this.failRenewal(id, null, now);
    return stale.length;
  }

  async cancelSubscription(tokenHash: string, now: Date): Promise<{ cancelledAt: Date } | null> {
    const subscription = await this.prisma.subscription.findFirst({
      where: { cancelTokenHash: tokenHash },
      select: { id: true },
    });
    if (!subscription) return null;

    // Conditional, so cancelling twice keeps the first time.
    await this.prisma.subscription.updateMany({
      where: { id: subscription.id, status: { not: "cancelled" } },
      data: { status: "cancelled", cancelledAt: now, nextChargeOn: null },
    });
    const after = await this.prisma.subscription.findUniqueOrThrow({
      where: { id: subscription.id },
      select: { cancelledAt: true },
    });
    return { cancelledAt: after.cancelledAt ?? now };
  }
}

/**
 * The donation a provider transaction belongs to. Our `ref` (sent to the
 * provider as the merchant reference and read back from the provider, not
 * from the notification) comes first, because a renewal is only known by its
 * ref until it is charged; then the transaction id and the order code.
 * A first payment must also be for that donation's own order.
 */
async function findDonation(db: Db, transaction: ProviderTransaction): Promise<DonationRow | null> {
  const ref = transaction.merchantReference;
  const candidates = await db.donation.findMany({
    where: {
      OR: [
        ...(ref ? [{ publicRef: ref }] : []),
        { providerTransactionId: transaction.transactionId },
        { providerOrderCode: transaction.orderCode },
      ],
    },
    select: donationSelect,
  });
  const donation =
    candidates.find((d) => ref !== null && d.publicRef === ref) ??
    candidates.find((d) => d.providerTransactionId === transaction.transactionId) ??
    candidates.find((d) => d.providerOrderCode === transaction.orderCode);
  if (!donation) return null;
  if (!isRenewal(donation) && donation.providerOrderCode !== transaction.orderCode) return null;
  return donation;
}

/** Why a confirmed payment cannot mark this donation PAID, or null if it can. */
function paymentProblem(donation: DonationRow, transaction: ProviderTransaction): string | null {
  if (transaction.status !== "PAID") return `the provider reports the transaction as ${transaction.status}`;
  if (transaction.currency !== donation.currency) return `currency ${transaction.currency} instead of ${donation.currency}`;
  if (transaction.amountCents !== donation.amountCents) {
    return `amount ${transaction.amountCents} cents instead of ${donation.amountCents}`;
  }
  return null;
}

/**
 * Marks the donation PAID whatever its status (the money was taken, even if
 * the donor had come back through the failure URL first). A first monthly
 * payment starts the subscription; a renewal moves it to next month.
 * Returns null if the donation was already PAID.
 */
async function markPaid(db: Db, donation: DonationRow, transactionId: string, now: Date): Promise<PaidDonation | null> {
  const { count } = await db.donation.updateMany({
    where: { id: donation.id, status: { not: "PAID" } },
    data: { status: "PAID", paidAt: now, providerTransactionId: transactionId },
  });
  if (count === 0) return null;

  const today = utcDay(now);
  let subscription: PaidDonation["subscription"] = null;

  if (isRenewal(donation) && donation.subscriptionId) {
    const current = await db.subscription.findUniqueOrThrow({
      where: { id: donation.subscriptionId },
      select: { id: true, status: true, createdAt: true, nextChargeOn: true },
    });
    let nextChargeOn = current.nextChargeOn;
    if (current.status === "active") {
      nextChargeOn = nextChargeDay(current.createdAt.getUTCDate(), today);
      await db.subscription.update({ where: { id: current.id }, data: { nextChargeOn } });
    }
    subscription = { id: current.id, nextChargeOn, cancelToken: null };
  } else if (donation.type === "MONTHLY" && !donation.subscriptionId) {
    const cancelToken = newCancelToken();
    const created = await db.subscription.create({
      data: {
        donorId: donation.donorId,
        amountCents: donation.amountCents,
        currency: donation.currency,
        billingInterval: "monthly",
        status: "active",
        initialTransactionId: transactionId,
        // Billed on this day of the month from now on.
        createdAt: now,
        nextChargeOn: nextChargeDay(today.getUTCDate(), today),
        cancelTokenHash: hashCancelToken(cancelToken),
      },
      select: { id: true, nextChargeOn: true },
    });
    await db.donation.update({ where: { id: donation.id }, data: { subscriptionId: created.id } });
    subscription = { ...created, cancelToken };
  }

  const donor = await db.donor.findUniqueOrThrow({
    where: { id: donation.donorId },
    select: { fullName: true, email: true },
  });

  return {
    donationId: donation.id,
    ref: donation.publicRef,
    type: donation.type as DonationType,
    amountCents: donation.amountCents,
    currency: donation.currency,
    paidAt: now,
    locale: LOCALES.find((locale) => locale === donation.locale) ?? DEFAULT_LOCALE,
    donor,
    renewal: isRenewal(donation),
    subscription,
  };
}

/**
 * Marks a PENDING donation FAILED. A PAID donation stays PAID, and a donor's
 * own CANCELLED stays. A declined renewal is retried a few days later, and
 * after MAX_RENEWAL_ATTEMPTS in a row the subscription stops (`failed`).
 * Returns false if the donation was not PENDING.
 */
async function markFailed(db: Db, donation: DonationRow, transactionId: string | null, now: Date): Promise<boolean> {
  const { count } = await db.donation.updateMany({
    where: { id: donation.id, status: "PENDING" satisfies DonationStatus },
    data: { status: "FAILED", ...(transactionId ? { providerTransactionId: transactionId } : {}) },
  });
  if (count === 0) return false;

  if (isRenewal(donation) && donation.subscriptionId) {
    const subscriptionId = donation.subscriptionId;
    // Declined renewals tried since the last successful payment, this one included.
    const lastPaid = await db.donation.findFirst({
      where: { subscriptionId, status: "PAID", paidAt: { not: null } },
      orderBy: { paidAt: "desc" },
      select: { paidAt: true },
    });
    const failuresInARow = await db.donation.count({
      where: {
        subscriptionId,
        status: "FAILED",
        providerOrderCode: { startsWith: RENEWAL_ORDER_PREFIX },
        ...(lastPaid?.paidAt ? { createdAt: { gt: lastPaid.paidAt } } : {}),
      },
    });
    const retryOn = retryDay(utcDay(now), failuresInARow);
    await db.subscription.updateMany({
      where: { id: subscriptionId, status: "active" },
      data: retryOn ? { nextChargeOn: retryOn } : { status: "failed", nextChargeOn: null },
    });
  }
  return true;
}
