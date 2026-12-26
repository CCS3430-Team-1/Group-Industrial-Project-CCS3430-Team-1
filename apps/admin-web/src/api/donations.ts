import type { DonationList, DonationQuery } from "../types";

const DEFAULT_API_BASE_URL = "/api/v1";

export class DonationApiError extends Error {
  constructor(readonly status: number) {
    super(`Donation request failed with status ${status}`);
    this.name = "DonationApiError";
  }
}

function getDonationsUrl(query: DonationQuery): string {
  const baseUrl: string =
    import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.search) params.set("q", query.search);
  if (query.status) params.set("status", query.status);
  if (query.type) params.set("type", query.type);
  if (query.fromDate) params.set("from", query.fromDate);
  if (query.toDate) params.set("to", query.toDate);

  return `${baseUrl.replace(/\/+$/, "")}/admin/donations?${params}`;
}

export async function fetchDonations(
  query: DonationQuery,
  signal?: AbortSignal,
): Promise<DonationList> {
  let response: Response;
  try {
    response = await fetch(getDonationsUrl(query), {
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
