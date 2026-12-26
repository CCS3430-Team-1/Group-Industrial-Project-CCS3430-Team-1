import type { PrismaClient } from "@prisma/client";

export interface DateRange {
  from: Date | null;
  to: Date | null;
}

export interface DonationTotalRow {
  currency: string;
  donation_count: number;
  total_amount_cents: number;
}

export interface MonthlyTrendRow extends DonationTotalRow {
  month: string;
}

export interface RecurrenceSplitRow extends DonationTotalRow {
  donation_type: "ONE_OFF" | "MONTHLY";
}

export interface ReportService {
  getTotal(range: DateRange): Promise<DonationTotalRow[]>;
  getMonthlyTrend(range: DateRange): Promise<MonthlyTrendRow[]>;
  getRecurrenceSplit(range: DateRange): Promise<RecurrenceSplitRow[]>;
}

type RawTotalRow = {
  currency: string;
  donation_count: number;
  total_amount_cents: bigint | number | string;
};

type RawMonthlyRow = RawTotalRow & {
  month: string;
};

type RawSplitRow = RawTotalRow & {
  donation_type: "ONE_OFF" | "MONTHLY";
};

function toSafeNumber(value: bigint | number | string): number {
  if (typeof value === "number") return value;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`Aggregated amount exceeds safe integer range: ${String(value)}`);
  }
  return parsed;
}

export function createReportService(prisma: PrismaClient): ReportService {
  return {
    async getTotal({ from, to }) {
      const rows = await prisma.$queryRaw<RawTotalRow[]>`
        SELECT
          currency,
          COUNT(*)::int AS donation_count,
          COALESCE(SUM(amount_cents), 0)::bigint AS total_amount_cents
        FROM donations
        WHERE status = 'PAID'
          AND (${from}::timestamptz IS NULL OR paid_at >= ${from})
          AND (${to}::timestamptz IS NULL OR paid_at <  ${to})
        GROUP BY currency
        ORDER BY currency
      `;

      return rows.map((row) => ({
        currency: row.currency,
        donation_count: Number(row.donation_count),
        total_amount_cents: toSafeNumber(row.total_amount_cents),
      }));
    },

    async getMonthlyTrend({ from, to }) {
      const rows = await prisma.$queryRaw<RawMonthlyRow[]>`
        SELECT
          TO_CHAR(DATE_TRUNC('month', paid_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
          currency,
          COUNT(*)::int AS donation_count,
          COALESCE(SUM(amount_cents), 0)::bigint AS total_amount_cents
        FROM donations
        WHERE status = 'PAID'
          AND (${from}::timestamptz IS NULL OR paid_at >= ${from})
          AND (${to}::timestamptz IS NULL OR paid_at <  ${to})
        GROUP BY 1, 2
        ORDER BY 1 ASC, 2 ASC
      `;

      return rows.map((row) => ({
        month: row.month,
        currency: row.currency,
        donation_count: Number(row.donation_count),
        total_amount_cents: toSafeNumber(row.total_amount_cents),
      }));
    },

    async getRecurrenceSplit({ from, to }) {
      const rows = await prisma.$queryRaw<RawSplitRow[]>`
        SELECT
          type AS donation_type,
          currency,
          COUNT(*)::int AS donation_count,
          COALESCE(SUM(amount_cents), 0)::bigint AS total_amount_cents
        FROM donations
        WHERE status = 'PAID'
          AND (${from}::timestamptz IS NULL OR paid_at >= ${from})
          AND (${to}::timestamptz IS NULL OR paid_at <  ${to})
        GROUP BY 1, 2
        ORDER BY 1, 2
      `;

      return rows.map((row) => ({
        donation_type: row.donation_type,
        currency: row.currency,
        donation_count: Number(row.donation_count),
        total_amount_cents: toSafeNumber(row.total_amount_cents),
      }));
    },
  };
}