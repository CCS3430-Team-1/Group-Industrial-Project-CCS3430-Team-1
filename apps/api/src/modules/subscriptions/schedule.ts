/**
 * Billing dates of monthly donations. All dates are calendar days in UTC,
 * held as a Date at 00:00Z (the form Prisma uses for `@db.Date` columns).
 */

/**
 * After a declined renewal, try again this many days later: day 3 after the
 * first failure, day 7 after the second. The third failure in a row stops the
 * subscription (status `failed`).
 */
export const RENEWAL_RETRY_DAYS = [3, 4] as const;
export const MAX_RENEWAL_ATTEMPTS = RENEWAL_RETRY_DAYS.length + 1;

/**
 * A renewal charge whose result never arrived (timeout, then no webhook) is
 * treated as failed after this long. Viva retries a webhook for 23 hours, so
 * by then it is not coming.
 */
export const STALE_RENEWAL_MS = 48 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC calendar day of an instant. */
export function utcDay(instant: Date): Date {
  return new Date(Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth(), instant.getUTCDate()));
}

export function addDays(day: Date, days: number): Date {
  return new Date(utcDay(day).getTime() + days * DAY_MS);
}

/** `YYYY-MM-DD`. */
export function isoDay(day: Date): string {
  return utcDay(day).toISOString().slice(0, 10);
}

/**
 * The first billing day strictly after `after`. A subscription is billed on
 * the day of the month of its first payment (`anchorDay`); in shorter months
 * on the last day instead (31 → 28 February → 31 March).
 *
 * Because a late (retried) charge is at most a week behind its billing day,
 * "the next billing day after the charge" is always the following month's.
 */
export function nextChargeDay(anchorDay: number, after: Date): Date {
  const from = utcDay(after);
  let year = from.getUTCFullYear();
  let month = from.getUTCMonth();
  for (;;) {
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const candidate = new Date(Date.UTC(year, month, Math.min(anchorDay, lastDay)));
    if (candidate > from) return candidate;
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
}

/** When to try a declined renewal again, or null when it is time to stop. `failuresInARow` counts this one. */
export function retryDay(today: Date, failuresInARow: number): Date | null {
  const wait = RENEWAL_RETRY_DAYS[failuresInARow - 1];
  return wait === undefined ? null : addDays(today, wait);
}
