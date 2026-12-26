import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatDonationCount,
  formatMonth,
  formatMonthChange,
  formatMonthRange,
  formatWholeEuros,
  getMonthChange,
} from "./format";

function toMonth(month: string, amountCents: number) {
  return { month, amountCents, count: 1 };
}

describe("report formats", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00Z") });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats money, months and counts", () => {
    expect(formatWholeEuros(50000)).toBe("€500");
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatDonationCount(1)).toBe("1 donation");
    expect(formatDonationCount(2)).toBe("2 donations");
  });

  it("shows the first and last month as a range", () => {
    const months = [toMonth("2026-07", 1), toMonth("2026-12", 1)];

    expect(formatMonthRange(months)).toBe("Jul 2026 – Dec 2026");
    expect(formatMonthRange(months.slice(0, 1))).toBe("Jul 2026");
    expect(formatMonthRange([])).toBe("");
  });

  it.each([
    [10000, 11200, "+12% this month"],
    [10000, 9200, "-8% this month"],
    [10000, 10000, "0% this month"],
  ])("compares %i with %i as %s", (previous, latest, label) => {
    const change = getMonthChange([
      toMonth("2026-11", previous),
      toMonth("2026-12", latest),
    ]);

    expect(formatMonthChange(change ?? NaN)).toBe(label);
  });

  it("leaves the change out when there is nothing to compare", () => {
    const november = toMonth("2026-11", 10000);
    const december = toMonth("2026-12", 11200);

    expect(getMonthChange([])).toBeNull();
    expect(getMonthChange([december])).toBeNull();
    expect(getMonthChange([toMonth("2026-11", 0), december])).toBeNull();
    expect(getMonthChange([toMonth("2026-10", 5000), november])).toBeNull();
  });
});
