const EUROS = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
});

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatEuros(cents: number): string {
  return EUROS.format(cents / 100);
}

export function formatDate(isoDate: string): string {
  return DATE.format(new Date(isoDate));
}
