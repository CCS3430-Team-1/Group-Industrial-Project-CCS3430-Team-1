import type { PrismaClient } from "@prisma/client";
import type { Period } from "../../http/period.js";
import { startOfDay } from "../admin/admin.repository.js";
import type { DonationType } from "../donations/donation.types.js";

/** Paid donations of one type in one month. */
export interface MonthlyFigure {
  /** `yyyy-mm`, in UTC. */
  month: string;
  type: DonationType;
  count: number;
  amountCents: number;
}

export interface ReportRepository {
  /** Paid donations by payment date, oldest month first. Months without any are left out. */
  monthlyFigures(period: Period): Promise<MonthlyFigure[]>;
}

/** Only sums and counts leave the database, never a donor or a single donation. */
export class PrismaReportRepository implements ReportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async monthlyFigures({ from, to }: Period): Promise<MonthlyFigure[]> {
    const start = from ? startOfDay(from) : null;
    // `to` is inclusive: everything before the next day starts.
    const end = to ? startOfDay(to, 1) : null;
    const rows = await this.prisma.$queryRaw<{ month: string; type: DonationType; count: number; amountCents: bigint }[]>`
      SELECT
        to_char(date_trunc('month', paid_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
        type,
        count(*)::int AS count,
        sum(amount_cents)::bigint AS "amountCents"
      FROM donations
      WHERE status = 'PAID'
        AND paid_at IS NOT NULL
        AND (${start}::timestamptz IS NULL OR paid_at >= ${start})
        AND (${end}::timestamptz IS NULL OR paid_at < ${end})
      GROUP BY 1, 2
      ORDER BY 1, 2
    `;
    return rows.map((row) => ({ ...row, amountCents: Number(row.amountCents) }));
  }
}
