import type {
  DonationFilterValues,
  DonationList,
  DonationQuery,
} from "../types";
import { fetchJson } from "./request";

function getFilterParams(filters: DonationFilterValues): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set("q", filters.search);
  if (filters.status) params.set("status", filters.status);
  if (filters.type) params.set("type", filters.type);
  if (filters.fromDate) params.set("from", filters.fromDate);
  if (filters.toDate) params.set("to", filters.toDate);
  return params;
}

function getDonationsPath(query: DonationQuery): string {
  const params = getFilterParams(query);
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  return `/admin/donations?${params}`;
}

export function getDonationsExportPath(filters: DonationFilterValues): string {
  const params = getFilterParams(filters).toString();
  return `/admin/donations/export${params ? `?${params}` : ""}`;
}

export function fetchDonations(
  query: DonationQuery,
  signal?: AbortSignal,
): Promise<DonationList> {
  return fetchJson<DonationList>(getDonationsPath(query), signal);
}
