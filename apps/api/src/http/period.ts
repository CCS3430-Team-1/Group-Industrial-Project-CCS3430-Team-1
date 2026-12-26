import { z } from "zod";

/** The `from` and `to` query parameters: days in UTC, both inclusive (ADR 0001). */
export interface Period {
  from?: string;
  to?: string;
}

const dateMessage = "Must be a date like 2026-11-30.";
/** Years 2000 to 2999: PostgreSQL and JavaScript disagree on the far ends of the calendar. */
const day = z.iso.date({ error: dateMessage, abort: true }).regex(/^2/, { error: dateMessage });

/** For a zod object; add `.refine(datesInOrder, datesInOrderError)` to the finished object. */
export const periodFields = { from: day.optional(), to: day.optional() };
export const datesInOrder = ({ from, to }: Period) => !from || !to || from <= to;
export const datesInOrderError = { path: ["to"], error: "Must not be before the start date." };
