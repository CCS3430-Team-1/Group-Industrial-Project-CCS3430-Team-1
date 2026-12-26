import { z } from "zod";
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

const dateMessage = "Must be a date like 2026-11-30.";
/** Years 2000 to 2999: PostgreSQL and JavaScript disagree on the far ends of the calendar. */
const day = z.iso.date({ error: dateMessage, abort: true }).regex(/^2/, { error: dateMessage });

const search = z
  .string({ error: "Must be text." })
  .trim()
  .max(100, { error: "Must be at most 100 characters." })
  // PostgreSQL text cannot hold a NUL character.
  .refine((q) => !q.includes("\0"), { error: "Must be text." });

const donationFilters = z.object({
  status: z.enum(DONATION_STATUSES, { error: `Must be one of ${DONATION_STATUSES.join(", ")}.` }).optional(),
  type: z.enum(DONATION_TYPES, { error: `Must be one of ${DONATION_TYPES.join(", ")}.` }).optional(),
  from: day.optional(),
  to: day.optional(),
  q: search.optional(),
});

const datesInOrder = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const datesInOrderError = { path: ["to"], error: "Must not be before the start date." };

/** Query of `GET /admin/donations/export`. */
export const donationExportQuerySchema = donationFilters.refine(datesInOrder, datesInOrderError);
/** Query of `GET /admin/donations`. */
export const donationListQuerySchema = donationFilters
  .extend({ page, pageSize })
  .refine(datesInOrder, datesInOrderError);
/** Query of `GET /admin/opt-ins`. */
export const optInListQuerySchema = z.object({ page, pageSize, q: search.optional() });

export type DonationFilters = z.infer<typeof donationExportQuerySchema>;
