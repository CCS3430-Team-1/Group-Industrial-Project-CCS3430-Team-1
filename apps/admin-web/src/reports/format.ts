const EUROS = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });

const WHOLE_EUROS = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

export function formatEuros(cents: number): string {
  return EUROS.format(cents / 100);
}

export function formatWholeEuros(cents: number): string {
  return WHOLE_EUROS.format(cents / 100);
}

export function formatMonth(month: string): string {
  return MONTH.format(new Date(`${month}-01T00:00:00Z`));
}

export function formatDonationCount(count: number): string {
  return `${count} ${count === 1 ? "donation" : "donations"}`;
}
