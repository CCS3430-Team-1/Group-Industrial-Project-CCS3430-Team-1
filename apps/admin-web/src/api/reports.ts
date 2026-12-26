import type { components } from "../../../../packages/api-client/src/generated/openapi";
import { AuthApiError, parseErrorResponse, resolveApiBaseUrl } from "./auth";

/** Types generated from openapi/openapi.yaml (packages/api-client). */
type Schemas = components["schemas"];

export type ReportTotals = Schemas["Totals"];
export type ReportMonth = Schemas["MonthlyTrend"]["months"][number];
export type ReportSplit = Schemas["Split"];

/** Days like `2026-11-30`, both inclusive. Leave one out for no limit on that side. */
export interface ReportPeriod {
  from?: string;
  to?: string;
}

/** Everything the reports page shows. Paid donations only, amounts in cents, no donor data. */
export interface ReportFigures {
  totals: ReportTotals;
  /** Oldest first, with quiet months included. Empty when nothing was donated. */
  months: ReportMonth[];
  split: ReportSplit;
}

export interface CsvFile {
  filename: string;
  content: Blob;
}

export interface ReportsClient {
  getFigures(period?: ReportPeriod, signal?: AbortSignal): Promise<ReportFigures>;
  exportCsv(period?: ReportPeriod): Promise<CsvFile>;
}

function periodQuery({ from, to }: ReportPeriod): string {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  return query && `?${query}`;
}

export function createReportsClient(apiBaseUrl: string = resolveApiBaseUrl()): ReportsClient {
  const baseUrl = `${apiBaseUrl.replace(/\/+$/, "")}/reports`;

  async function get(path: string, accept: string, fallbackMessage: string, signal?: AbortSignal): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, { credentials: "include", headers: { Accept: accept }, signal });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      throw new AuthApiError(
        0,
        "NETWORK_ERROR",
        "Unable to reach the server. Please check your connection and try again.",
      );
    }
    if (!response.ok) throw await parseErrorResponse(response, fallbackMessage);
    return response;
  }

  return {
    async getFigures(period = {}, signal) {
      const query = periodQuery(period);
      const load = async <T>(path: string): Promise<T> => {
        const response = await get(`${path}${query}`, "application/json", "Unable to load the figures.", signal);
        return (await response.json()) as T;
      };
      const [totals, trend, split] = await Promise.all([
        load<ReportTotals>("/totals"),
        load<Schemas["MonthlyTrend"]>("/monthly-trend"),
        load<ReportSplit>("/split"),
      ]);
      return { totals, months: trend.months, split };
    },

    async exportCsv(period = {}) {
      const response = await get(`/export${periodQuery(period)}`, "text/csv", "Unable to export the figures.");
      const filename = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
      return { filename: filename ?? "monthly-report.csv", content: await response.blob() };
    },
  };
}

export const reportsApi: ReportsClient = createReportsClient();
