import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES } from "../donations/donation.types.js";

const localeError = `Must be one of ${LOCALES.join(", ")}.`;

/** Query of `GET /content` and `GET /admin/content`. */
export const contentQuerySchema = z.object({
  locale: z.enum(LOCALES, { error: localeError }).default(DEFAULT_LOCALE),
});

const text = (max: number) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? "Required." : "Must be text.") })
    .trim()
    .min(1, { error: "Must not be empty." })
    .max(max, { error: `Must be at most ${max} characters.` })
    // PostgreSQL jsonb cannot hold a NUL character.
    .refine((value) => !value.includes("\0"), { error: "Must be text." });

/** ISO 13616 check digits: a mistyped IBAN would send donors' transfers astray. */
function hasValidCheckDigits(iban: string): boolean {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  return BigInt(digits) % 97n === 1n;
}

/**
 * Request body of `PUT /admin/content`. Mirrors `PageContent` in the
 * contract, and also refuses blank texts and an IBAN with wrong check
 * digits. Read-only and unknown fields are ignored, so an editor can send
 * back what it got from `GET /admin/content`.
 */
export const contentUpdateSchema = z.object({
  locale: z.enum(LOCALES, { error: (issue) => (issue.input === undefined ? "Required." : localeError) }),
  whyDonate: text(2000),
  impactNumbers: z
    .array(z.object({ value: text(20), label: text(100) }), {
      error: (issue) => (issue.input === undefined ? "Required." : "Must be a list."),
    })
    .max(2, { error: "Must be at most 2 impact numbers." }),
  iban: z
    .string({ error: (issue) => (issue.input === undefined ? "Required." : "Must be text.") })
    .regex(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/, {
      error: "Must be an IBAN in capitals without spaces.",
      abort: true,
    })
    .refine(hasValidCheckDigits, { error: "This IBAN is not valid. Check it for a typing mistake." }),
  accountHolder: text(120),
});

export type ContentUpdate = z.infer<typeof contentUpdateSchema>;
