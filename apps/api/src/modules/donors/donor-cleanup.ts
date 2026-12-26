import { Prisma, type PrismaClient } from "@prisma/client";
import { RENEWAL_ORDER_PREFIX } from "../payments/payment.types.js";

/** The rules in docs/privacy.md. Donors read them on the public site at /privacy. */
const UNPAID_DAYS = 90;
const PAID_YEARS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Large enough for a first run on an old database. */
const TRANSACTION = { timeout: 60_000 };

export interface DonorCleanupResult {
  /** Donors who never completed a payment, removed with their attempts. */
  deleted: number;
  /** Donors whose last payment is too long ago. Their amounts and dates stay. */
  anonymised: number;
}

/**
 * Applies the retention rules (#70). Both steps first lock the donors they
 * found and then check them again, because a donor can come back to donate at
 * the same moment: a new donation needs a lock on its donor. Donors who are
 * locked by somebody else are left for the next run.
 */
export class DonorCleanup {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(): Promise<DonorCleanupResult> {
    const now = this.now();
    return { deleted: await this.deleteNeverPaid(now), anonymised: await this.anonymiseLongAgo(now) };
  }

  private deleteNeverPaid(now: Date): Promise<number> {
    const expired = neverPaid(now);
    return this.prisma.$transaction(async (db) => {
      const ids = await lockDonors(db, expired);
      if (ids.length === 0) return 0;

      // `status` is checked on the row itself, so a payment confirmed right
      // now keeps its donation, and with it the donor.
      const attempts = Prisma.sql`
        SELECT o.id FROM donations o JOIN donors d ON d.id = o.donor_id
        WHERE d.id = ANY(${ids}::uuid[]) AND ${expired}`;
      await db.$executeRaw`DELETE FROM payment_events WHERE donation_id IN (${attempts})`;
      await db.$executeRaw`DELETE FROM donations WHERE status <> 'PAID' AND id IN (${attempts})`;
      return db.$executeRaw`DELETE FROM donors d WHERE d.id = ANY(${ids}::uuid[]) AND ${expired}`;
    }, TRANSACTION);
  }

  private anonymiseLongAgo(now: Date): Promise<number> {
    const expired = paidLongAgo(now);
    return this.prisma.$transaction(async (db) => {
      const locked = await lockDonors(db, expired);
      if (locked.length === 0) return 0;

      const donors = await db.$queryRaw<{ id: string }[]>`
        UPDATE donors d SET
          full_name = 'Deleted donor',
          email = 'deleted-' || d.id || '@example.invalid',
          opt_in_at = NULL,
          consent_text_version = NULL,
          updated_at = ${now}
        WHERE d.id = ANY(${locked}::uuid[]) AND ${expired}
        RETURNING d.id::text AS id`;
      const ids = donors.map(({ id }) => id);

      // The provider's codes lead back to the person in the provider's own records.
      await db.$executeRaw`
        DELETE FROM payment_events e USING donations o
        WHERE o.id = e.donation_id AND o.donor_id = ANY(${ids}::uuid[])`;
      await db.$executeRaw`
        UPDATE donations SET
          provider_transaction_id = NULL,
          provider_order_code = CASE
            WHEN starts_with(provider_order_code, ${RENEWAL_ORDER_PREFIX}) THEN provider_order_code
            ELSE 'deleted:' || id END,
          updated_at = ${now}
        WHERE donor_id = ANY(${ids}::uuid[])`;
      await db.$executeRaw`
        UPDATE subscriptions SET initial_transaction_id = NULL, updated_at = ${now}
        WHERE donor_id = ANY(${ids}::uuid[])`;
      return ids.length;
    }, TRANSACTION);
  }
}

async function lockDonors(db: Prisma.TransactionClient, expired: Prisma.Sql): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT d.id::text AS id FROM donors d WHERE ${expired} FOR UPDATE OF d SKIP LOCKED`;
  return rows.map(({ id }) => id);
}

/** No payment ever, and no attempt in the last 90 days. */
function neverPaid(now: Date): Prisma.Sql {
  const since = new Date(now.getTime() - UNPAID_DAYS * DAY_MS);
  return Prisma.sql`(
    d.created_at < ${since}
    AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.donor_id = d.id)
    AND NOT EXISTS (
      SELECT 1 FROM donations x
      WHERE x.donor_id = d.id AND (x.status = 'PAID' OR x.created_at >= ${since})
    )
  )`;
}

/**
 * Last payment more than 5 full calendar years ago, counted in Greek time like
 * the accounts. Donors who still get the newsletter, have a running monthly
 * donation or tried to donate in the last 90 days are kept.
 */
function paidLongAgo(now: Date): Prisma.Sql {
  const since = new Date(now.getTime() - UNPAID_DAYS * DAY_MS);
  return Prisma.sql`(
    NOT d.newsletter_opt_in
    AND d.email NOT LIKE 'deleted-%@example.invalid'
    AND EXISTS (SELECT 1 FROM donations x WHERE x.donor_id = d.id AND x.status = 'PAID')
    AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.donor_id = d.id AND s.status = 'active')
    AND NOT EXISTS (
      SELECT 1 FROM donations x
      WHERE x.donor_id = d.id AND (
        x.created_at >= ${since}
        OR (x.status = 'PAID' AND x.paid_at >= (
          date_trunc('year', ${now}::timestamptz AT TIME ZONE 'Europe/Athens') - make_interval(years => ${PAID_YEARS}::int)
        ) AT TIME ZONE 'Europe/Athens')
      )
    )
  )`;
}
