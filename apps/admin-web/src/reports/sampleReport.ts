import type { components } from "../../../../packages/api-client/src/generated/openapi";

export type Totals = components["schemas"]["Totals"];
export type MonthlyTrend = components["schemas"]["MonthlyTrend"];
export type Split = components["schemas"]["Split"];

export const SAMPLE_TOTALS: Totals = {
  totalAmountCents: 634000,
  donationCount: 128,
  averageAmountCents: 4953,
};

export const SAMPLE_TREND: MonthlyTrend = {
  months: [
    { month: "2026-07", amountCents: 62000, count: 14 },
    { month: "2026-08", amountCents: 74500, count: 16 },
    { month: "2026-09", amountCents: 81000, count: 17 },
    { month: "2026-10", amountCents: 96500, count: 20 },
    { month: "2026-11", amountCents: 128000, count: 26 },
    { month: "2026-12", amountCents: 192000, count: 35 },
  ],
};

export const SAMPLE_SPLIT: Split = {
  oneOff: { count: 88, amountCents: 452000 },
  monthly: { count: 40, amountCents: 182000 },
};
