import { toCsv } from "../../http/csv.js";
import type { Period } from "../../http/period.js";
import type { DonationType } from "../donations/donation.types.js";
import type { MonthlyFigure, ReportRepository } from "./reports.repository.js";

/** `SplitPart` in the contract. */
export interface Figure {
  count: number;
  amountCents: number;
}

/** `Totals` in the contract. */
export interface Totals extends Period {
  totalAmountCents: number;
  donationCount: number;
  averageAmountCents: number;
}

/** `MonthlyTrend` in the contract. */
export interface MonthlyTrend {
  months: ({ month: string } & Figure)[];
}

/** `Split` in the contract. */
export interface Split {
  oneOff: Figure;
  monthly: Figure;
}

const EXPORT_COLUMNS = ["month", "oneOffCount", "oneOffAmountCents", "monthlyCount", "monthlyAmountCents"] as const;

/** Read-only figures about paid donations, for managers and reporters. No donor data. */
export class ReportService {
  constructor(private readonly repository: ReportRepository) {}

  async totals(period: Period): Promise<Totals> {
    const { count, amountCents } = sum(await this.repository.monthlyFigures(period));
    return {
      ...period,
      totalAmountCents: amountCents,
      donationCount: count,
      averageAmountCents: count === 0 ? 0 : Math.round(amountCents / count),
    };
  }

  async monthlyTrend(period: Period): Promise<MonthlyTrend> {
    const months = byMonth(await this.repository.monthlyFigures(period));
    return { months: months.map(({ month, figures }) => ({ month, ...sum(figures) })) };
  }

  async split(period: Period): Promise<Split> {
    return splitByType(await this.repository.monthlyFigures(period));
  }

  async exportCsv(period: Period): Promise<string> {
    const rows = byMonth(await this.repository.monthlyFigures(period)).map(({ month, figures }) => {
      const { oneOff, monthly } = splitByType(figures);
      return {
        month,
        oneOffCount: oneOff.count,
        oneOffAmountCents: oneOff.amountCents,
        monthlyCount: monthly.count,
        monthlyAmountCents: monthly.amountCents,
      };
    });
    return toCsv(EXPORT_COLUMNS, rows);
  }
}

function sum(figures: readonly Figure[]): Figure {
  return figures.reduce<Figure>(
    (total, { count, amountCents }) => ({ count: total.count + count, amountCents: total.amountCents + amountCents }),
    { count: 0, amountCents: 0 },
  );
}

function splitByType(figures: readonly MonthlyFigure[]): Split {
  const ofType = (type: DonationType) => sum(figures.filter((figure) => figure.type === type));
  return { oneOff: ofType("ONE_OFF"), monthly: ofType("MONTHLY") };
}

/** One entry per month from the first to the last with donations; a quiet month between them has no figures. */
function byMonth(figures: readonly MonthlyFigure[]): { month: string; figures: MonthlyFigure[] }[] {
  const last = figures.at(-1)?.month;
  const months = [];
  for (let month = figures[0]?.month; month && last && month <= last; month = nextMonth(month)) {
    months.push({ month, figures: figures.filter((figure) => figure.month === month) });
  }
  return months;
}

/** `2026-12` → `2027-01` */
function nextMonth(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
}
