import { afterEach, describe, expect, it, vi } from "vitest";
import type { DonationQuery } from "../types";
import { fetchDonations, getDonationsExportPath } from "./donations";

const QUERY: DonationQuery = {
  page: 1,
  pageSize: 25,
  search: "",
  status: "",
  type: "",
  fromDate: "",
  toDate: "",
};

const EMPTY_LIST = { items: [], page: 1, pageSize: 25, total: 0 };

describe("fetchDonations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks for one page with credentials and leaves out empty filters", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(EMPTY_LIST));

    await expect(fetchDonations(QUERY)).resolves.toEqual(EMPTY_LIST);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/donations?page=1&pageSize=25",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });

  it("sends every filter under the name the API expects", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(EMPTY_LIST));

    await fetchDonations({
      page: 2,
      pageSize: 50,
      search: "maria+k@example.org",
      status: "CANCELLED",
      type: "ONE_OFF",
      fromDate: "2026-12-01",
      toDate: "2026-12-03",
    });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: "2",
      pageSize: "50",
      q: "maria+k@example.org",
      status: "CANCELLED",
      type: "ONE_OFF",
      from: "2026-12-01",
      to: "2026-12-03",
    });
  });

  it("reports the status of a refused request", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );

    await expect(fetchDonations(QUERY)).rejects.toMatchObject({
      name: "DonationApiError",
      status: 403,
    });
  });

  it("reports status 0 when the server can't be reached", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    await expect(fetchDonations(QUERY)).rejects.toMatchObject({ status: 0 });
  });
});

describe("getDonationsExportPath", () => {
  it("has no query when nothing is filtered", () => {
    expect(getDonationsExportPath(QUERY)).toBe("/admin/donations/export");
  });

  it("keeps the filters and leaves out the page", () => {
    const query: DonationQuery = {
      page: 3,
      pageSize: 50,
      search: "maria",
      status: "PAID",
      type: "MONTHLY",
      fromDate: "2026-12-01",
      toDate: "2026-12-03",
    };

    expect(getDonationsExportPath(query)).toBe(
      "/admin/donations/export?q=maria&status=PAID&type=MONTHLY&from=2026-12-01&to=2026-12-03",
    );
  });
});
