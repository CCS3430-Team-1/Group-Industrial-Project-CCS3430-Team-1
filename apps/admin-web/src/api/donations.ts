import type {
  DonationFilterValues,
  DonationList,
  DonationQuery,
} from "../types";
import { getApiUrl } from "./url";

export class DonationApiError extends Error {
  constructor(readonly status: number) {
    super(`Donation request failed with status ${status}`);
    this.name = "DonationApiError";
  }
}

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

export async function fetchDonations(
  query: DonationQuery,
  signal?: AbortSignal,
): Promise<DonationList> {
  let response: Response;
  try {
    response = await fetch(getApiUrl(getDonationsPath(query)), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch {
    throw new DonationApiError(0);
  }

  if (!response.ok) {
    throw new DonationApiError(response.status);
  }

  return (await response.json()) as DonationList;
}
