import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatDonationCount, formatEuros, formatMonth, formatWholeEuros } from "../reports/format";
import { SAMPLE_SPLIT, SAMPLE_TOTALS, SAMPLE_TREND } from "../reports/sampleReport";
import { ReportsPage } from "./ReportsPage";

describe("ReportsPage", () => {
  it("shows the three totals", () => {
    render(<ReportsPage />);

    expect(screen.getByText("Total donated").nextElementSibling).toHaveTextContent("€6,340.00");
    expect(screen.getByText("Donations").nextElementSibling).toHaveTextContent("128");
    expect(screen.getByText("Average donation").nextElementSibling).toHaveTextContent("€49.53");
  });

  it("shows the monthly trend chart with every month described", () => {
    render(<ReportsPage />);

    expect(screen.getByRole("heading", { level: 2, name: "Monthly trend" })).toBeInTheDocument();
    const chart = screen.getByRole("figure", { name: /^Monthly trend/ });
    expect(chart.querySelector("svg")).toBeInTheDocument();
    for (const item of SAMPLE_TREND.months) {
      expect(chart).toHaveAccessibleName(expect.stringContaining(formatMonth(item.month)));
    }
  });

  it("shows the one-off vs recurring chart with both amounts", () => {
    render(<ReportsPage />);

    expect(screen.getByRole("heading", { level: 2, name: "One-off vs recurring" })).toBeInTheDocument();
    const chart = screen.getByRole("figure", { name: /^One-off vs recurring/ });
    expect(chart).toHaveAccessibleName(expect.stringContaining("One-off: €4,520.00 from 88 donations"));
    expect(chart).toHaveAccessibleName(expect.stringContaining("Monthly: €1,820.00 from 40 donations"));
    expect(chart).toHaveTextContent("€4,520.00");
    expect(chart).toHaveTextContent("€1,820.00");
  });

  it("offers no edit actions and says the figures are samples", () => {
    render(<ReportsPage />);

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName("Export CSV");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(/Sample figures only/)).toBeInTheDocument();
  });
});

describe("report figures", () => {
  it("adds up across totals, trend and split", () => {
    const { months } = SAMPLE_TREND;
    const { oneOff, monthly } = SAMPLE_SPLIT;
    const { totalAmountCents, donationCount, averageAmountCents } = SAMPLE_TOTALS;

    expect(months.reduce((sum, item) => sum + item.amountCents, 0)).toBe(totalAmountCents);
    expect(months.reduce((sum, item) => sum + item.count, 0)).toBe(donationCount);
    expect(oneOff.amountCents + monthly.amountCents).toBe(totalAmountCents);
    expect(oneOff.count + monthly.count).toBe(donationCount);
    expect(Math.round(totalAmountCents / donationCount)).toBe(averageAmountCents);
  });

  it("formats money, months and counts", () => {
    expect(formatEuros(4953)).toBe("€49.53");
    expect(formatWholeEuros(50000)).toBe("€500");
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatDonationCount(1)).toBe("1 donation");
    expect(formatDonationCount(2)).toBe("2 donations");
  });
});
