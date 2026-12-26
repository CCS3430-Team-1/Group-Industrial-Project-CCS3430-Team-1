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

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatEuros(cents: number): string {
  return EUROS.format(cents / 100);
}

export function formatDate(isoDate: string): string {
  return DATE.format(new Date(isoDate));
}

export function formatDateTime(isoDate: string): string {
  return DATE_TIME.format(new Date(isoDate));
}

export function normalizeIban(iban: string): string {
  return iban.replace(/\s/g, "").toUpperCase();
}

export function formatIban(iban: string): string {
  return normalizeIban(iban).replace(/(.{4})(?=.)/g, "$1 ");
}
