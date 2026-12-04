/** Amount rules from the contract: integer euro cents, 5 to 10,000 EUR. */
export const MIN_CENTS = 500;
export const MAX_CENTS = 1_000_000;

/** Preset buttons from the brief, in euros. */
export const PRESET_EUROS = [5, 20, 50] as const;
export type PresetEuros = (typeof PRESET_EUROS)[number];
export const DEFAULT_PRESET: PresetEuros = 20;

export type AmountError = "required" | "format" | "min" | "max";

/**
 * Euros typed by the donor to cents. Accepts "20", "20.5", "20,50" and a
 * leading "€"; no thousands separators, at most two decimals. Integer maths
 * only, so 19.99 is exactly 1999 cents.
 */
export function parseEuros(input: string): number | null {
  const text = input.replace(/\s|€/g, "");
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const euros = Number(match[1]);
  const cents = Number((match[2] ?? "0").padEnd(2, "0"));
  return euros * 100 + cents;
}

export function validateAmount(input: string): { cents: number } | { error: AmountError } {
  if (input.trim() === "") return { error: "required" };
  const cents = parseEuros(input);
  if (cents === null) return { error: "format" };
  if (cents < MIN_CENTS) return { error: "min" };
  if (cents > MAX_CENTS) return { error: "max" };
  return { cents };
}

/** "€20" for whole euros, "€12.50" otherwise, in the page language. */
export function formatEuros(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
