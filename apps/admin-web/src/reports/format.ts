import type { ReportMonth } from "../api/reportsClient";

const WHOLE_EUROS = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const CHANGE = new Intl.NumberFormat("en-IE", {
  style: "percent",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

export function formatWholeEuros(cents: number): string {
  return WHOLE_EUROS.format(cents / 100);
}

export function formatMonth(month: string): string {
  return MONTH.format(new Date(`${month}-01T00:00:00Z`));
}

export function formatDonationCount(count: number): string {
  return `${count} ${count === 1 ? "donation" : "donations"}`;
}

export function formatMonthRange(months: ReportMonth[]): string {
  const first = months[0];
  const last = months.at(-1);
  if (!first || !last) return "";
  if (first.month === last.month) return formatMonth(first.month);
  return `${formatMonth(first.month)} – ${formatMonth(last.month)}`;
}

export function getMonthChange(months: ReportMonth[]): number | null {
  const [previous, latest] = months.slice(-2);
  const currentMonth = new Date().toISOString().slice(0, 7);
  if (!previous || !latest) return null;
  if (latest.month !== currentMonth || previous.amountCents === 0) return null;
  return latest.amountCents / previous.amountCents - 1;
}

export function formatMonthChange(change: number): string {
  return `${CHANGE.format(change)} this month`;
}
