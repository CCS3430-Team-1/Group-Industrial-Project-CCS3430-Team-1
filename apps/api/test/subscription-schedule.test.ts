import { afterEach, describe, expect, it, vi } from "vitest";
import { startRenewalScheduler } from "../src/jobs/renewal-scheduler.js";
import type { SubscriptionService } from "../src/modules/subscriptions/subscription.service.js";
import { isoDay, MAX_RENEWAL_ATTEMPTS, nextChargeDay, retryDay, utcDay } from "../src/modules/subscriptions/schedule.js";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("nextChargeDay", () => {
  it.each([
    [15, "2026-01-15", "2026-02-15"],
    [15, "2026-01-14", "2026-01-15"],
    [31, "2026-01-31", "2026-02-28"],
    [31, "2026-02-28", "2026-03-31"],
    [30, "2026-02-28", "2026-03-30"],
    [29, "2028-01-29", "2028-02-29"],
    [31, "2026-04-30", "2026-05-31"],
    [10, "2026-12-10", "2027-01-10"],
    [31, "2026-12-31", "2027-01-31"],
    // Paid late after retries: still next month's billing day.
    [31, "2026-03-03", "2026-03-31"],
    [1, "2026-03-08", "2026-04-01"],
  ])("anchor %i after %s is %s", (anchor, after, expected) => {
    expect(isoDay(nextChargeDay(anchor, day(after)))).toBe(expected);
  });

  it("ignores the time of day", () => {
    expect(isoDay(nextChargeDay(31, new Date("2026-01-31T23:59:59Z")))).toBe("2026-02-28");
  });
});

describe("retryDay", () => {
  it("retries after 3, then 4 more days, then gives up", () => {
    expect(MAX_RENEWAL_ATTEMPTS).toBe(3);
    expect(isoDay(retryDay(day("2026-02-28"), 1)!)).toBe("2026-03-03");
    expect(isoDay(retryDay(day("2026-03-03"), 2)!)).toBe("2026-03-07");
    expect(retryDay(day("2026-03-07"), 3)).toBeNull();
  });
});

describe("utcDay", () => {
  it("drops the time", () => {
    expect(utcDay(new Date("2026-05-06T21:30:00Z"))).toEqual(day("2026-05-06"));
  });
});

describe("startRenewalScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("runs soon after start-up, then every interval, never two runs at once", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => {});
    let release: () => void = () => {};
    const runRenewals = vi.fn(
      () =>
        new Promise<{ expired: number; paid: number; declined: number; unknown: number; stopped: boolean }>((resolve) => {
          release = () => resolve({ expired: 0, paid: 1, declined: 0, unknown: 0, stopped: false });
        }),
    );
    const scheduler = startRenewalScheduler({ runRenewals } as unknown as SubscriptionService, {
      firstRunMs: 1_000,
      intervalMs: 10_000,
    });

    await vi.advanceTimersByTimeAsync(999);
    expect(runRenewals).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(runRenewals).toHaveBeenCalledTimes(1);

    // The first run is still going at the first interval: skipped.
    await vi.advanceTimersByTimeAsync(9_000);
    expect(runRenewals).toHaveBeenCalledTimes(1);

    release();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(runRenewals).toHaveBeenCalledTimes(2);

    scheduler.stop();
    release();
    await vi.advanceTimersByTimeAsync(50_000);
    expect(runRenewals).toHaveBeenCalledTimes(2);
  });

  it("logs a failed run and keeps going", async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const runRenewals = vi.fn().mockRejectedValue(new Error("database down"));
    const scheduler = startRenewalScheduler({ runRenewals } as unknown as SubscriptionService, {
      firstRunMs: 0,
      intervalMs: 1_000,
    });

    await vi.advanceTimersByTimeAsync(1_000);
    scheduler.stop();

    expect(runRenewals).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith("Renewal run failed:", expect.any(Error));
  });
});
