import { z } from "zod";
import {
  DEFAULT_LOCALE,
  DONATION_TYPES,
  LOCALES,
  MAX_AMOUNT_CENTS,
  MIN_AMOUNT_CENTS,
} from "./donation.types.js";

const required = (otherwise: string) => (issue: { input: unknown }) =>
  issue.input === undefined ? "Required." : otherwise;

const amountMessage = `Must be between ${MIN_AMOUNT_CENTS} and ${MAX_AMOUNT_CENTS}.`;

/** A donor's e-mail address, as the contract accepts it. */
export const emailSchema = z
  .string({ error: required("Must be text.") })
  .trim()
  .max(254, { error: "Must be at most 254 characters." })
  .pipe(z.email({ error: "Must be a valid e-mail address." }));

/**
 * Request body of `POST /donations`. Mirrors `DonationCreate` in
 * openapi/openapi.yaml; test/contract.test.ts checks that both accept and
 * reject the same inputs.
 */
export const donationCreateSchema = z.strictObject({
  amountCents: z
    .number({ error: required("Must be a number of euro cents.") })
    .int({ error: "Must be a whole number of euro cents." })
    .min(MIN_AMOUNT_CENTS, { error: amountMessage })
    .max(MAX_AMOUNT_CENTS, { error: amountMessage }),
  type: z.enum(DONATION_TYPES, { error: required(`Must be one of ${DONATION_TYPES.join(", ")}.`) }),
  fullName: z
    .string({ error: required("Must be text.") })
    .trim()
    .min(2, { error: "Must be at least 2 characters." })
    .max(120, { error: "Must be at most 120 characters." }),
  email: emailSchema,
  newsletterOptIn: z.boolean({ error: "Must be true or false." }).default(false),
  locale: z.enum(LOCALES, { error: `Must be one of ${LOCALES.join(", ")}.` }).default(DEFAULT_LOCALE),
});

export type DonationCreateInput = z.infer<typeof donationCreateSchema>;

/** `DonationRef` in the contract. */
export const donationRefSchema = z.string().regex(/^[A-Za-z0-9_-]{12,32}$/);

/**
 * Request body of `POST /payments/return`. Mirrors `PaymentReturn` in the
 * contract. The order code is the one the provider adds to the return URL
 * (Viva: the `s` query parameter).
 */
export const paymentReturnSchema = z.strictObject({
  orderCode: z
    .string({ error: required("Must be text.") })
    .regex(/^[0-9]{10,20}$/, { error: "Must be the 10 to 20 digit order code from the return URL." }),
  result: z.enum(["success", "failure"], { error: required("Must be one of success, failure.") }),
});

export type PaymentReturnInput = z.infer<typeof paymentReturnSchema>;
