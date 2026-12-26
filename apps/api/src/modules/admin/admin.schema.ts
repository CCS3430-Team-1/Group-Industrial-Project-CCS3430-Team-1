import { z } from "zod";
import { datesInOrder, datesInOrderError, periodFields } from "../../http/period.js";
import { emailSchema } from "../donations/donation.schema.js";
import { DONATION_STATUSES, DONATION_TYPES } from "../donations/donation.types.js";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Query parameters are text; `1e2`, `0x10` and an empty value are not page numbers. */
const wholeNumber = (max: number, message: string) =>
  z
    .string({ error: message })
    .regex(/^[0-9]+$/, { error: message })
    .transform(Number)
    .pipe(z.number().min(1, { error: message }).max(max, { error: message }));

const page = wholeNumber(Number.MAX_SAFE_INTEGER, "Must be a whole number, 1 or more.").default(1);
const pageSize = wholeNumber(MAX_PAGE_SIZE, `Must be a whole number from 1 to ${MAX_PAGE_SIZE}.`).default(
  DEFAULT_PAGE_SIZE,
);

const search = z
  .string({ error: "Must be text." })
  .trim()
  .max(100, { error: "Must be at most 100 characters." })
  // PostgreSQL text cannot hold a NUL character.
  .refine((q) => !q.includes("\0"), { error: "Must be text." });

const donationFilters = z.object({
  status: z.enum(DONATION_STATUSES, { error: `Must be one of ${DONATION_STATUSES.join(", ")}.` }).optional(),
  type: z.enum(DONATION_TYPES, { error: `Must be one of ${DONATION_TYPES.join(", ")}.` }).optional(),
  ...periodFields,
  q: search.optional(),
});

/** Query of `GET /admin/donations/export`. */
export const donationExportQuerySchema = donationFilters.refine(datesInOrder, datesInOrderError);
/** Query of `GET /admin/donations`. */
export const donationListQuerySchema = donationFilters
  .extend({ page, pageSize })
  .refine(datesInOrder, datesInOrderError);
/** Query of `GET /admin/opt-ins` and `GET /admin/subscriptions`. */
export const donorListQuerySchema = z.object({ page, pageSize, q: search.optional() });
/** Body of `POST /admin/opt-ins/withdraw`. Mirrors `OptInWithdraw` in the contract. */
export const optInWithdrawSchema = z.strictObject({ email: emailSchema });
/** Path of `POST /admin/subscriptions/{id}/cancel`. */
export const subscriptionParamsSchema = z.object({ id: z.uuid({ error: "Must be a UUID." }) });

export type DonationFilters = z.infer<typeof donationExportQuerySchema>;
