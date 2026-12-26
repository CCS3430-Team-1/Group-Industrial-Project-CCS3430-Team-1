import { afterEach, describe, expect, it, vi } from "vitest";
import { createReportsClient } from "./reportsClient";

const TOTALS = { totalAmountCents: 9000, donationCount: 3, averageAmountCents: 3000 };
const MONTHS = [
  { month: "2026-10", amountCents: 5000, count: 2 },
  { month: "2026-11", amountCents: 4000, count: 1 },
];
const SPLIT = { oneOff: { count: 2, amountCents: 5000 }, monthly: { count: 1, amountCents: 4000 } };

function mockApi(answers: Record<string, () => Response>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = String(input).replace(/\?.*$/, "");
    const answer = answers[path];
    if (!answer) throw new Error(`Unexpected request: ${path}`);
    return answer();
  });
}

const FIGURES = {
  "/api/v1/reports/totals": () => Response.json(TOTALS),
  "/api/v1/reports/monthly-trend": () => Response.json({ months: MONTHS }),
  "/api/v1/reports/split": () => Response.json(SPLIT),
};

describe("createReportsClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the totals, months and split with the staff session", async () => {
    const fetchMock = mockApi(FIGURES);

    await expect(createReportsClient("/api/v1/").getFigures()).resolves.toEqual({
      totals: TOTALS,
      months: MONTHS,
      split: SPLIT,
    });
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(Object.keys(FIGURES).sort());
    for (const [, init] of fetchMock.mock.calls) expect(init).toMatchObject({ credentials: "include" });
  });

  it("asks for the same period everywhere, leaving out an empty side", async () => {
    const fetchMock = mockApi({
      ...FIGURES,
      "/api/v1/reports/export": () => new Response("month\r\n"),
    });
    const client = createReportsClient("/api/v1");

    await client.getFigures({ from: "2026-10-01", to: "2026-11-30" });
    await client.exportCsv({ from: "2026-10-01", to: "" });

    const queries = fetchMock.mock.calls.map(([url]) => String(url).split("?")[1]);
    expect(queries).toEqual([
      ...Array<string>(3).fill("from=2026-10-01&to=2026-11-30"),
      "from=2026-10-01",
    ]);
  });

  it("downloads the CSV under the name the API gives it", async () => {
    mockApi({
      "/api/v1/reports/export": () =>
        new Response("month,oneOffCount\r\n2026-11,1\r\n", {
          headers: { "Content-Disposition": 'attachment; filename="monthly-report-2026-12-26.csv"' },
        }),
    });

    const file = await createReportsClient("/api/v1").exportCsv();

    expect(file.filename).toBe("monthly-report-2026-12-26.csv");
    expect(file.content.size).toBe("month,oneOffCount\r\n2026-11,1\r\n".length);
  });

  it("passes on the API's error, so the page can tell an ended session from no access", async () => {
    mockApi({
      ...FIGURES,
      "/api/v1/reports/split": () =>
        Response.json({ error: { code: "UNAUTHORIZED", message: "Please sign in." } }, { status: 401 }),
      "/api/v1/reports/export": () => new Response("<html>", { status: 502 }),
    });
    const client = createReportsClient("/api/v1");

    await expect(client.getFigures()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Please sign in.",
    });
    await expect(client.exportCsv()).rejects.toMatchObject({
      status: 502,
      message: "Unable to export the figures.",
    });
  });

  it("reports an unreachable server, but lets a cancelled request through as cancelled", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const client = createReportsClient("/api/v1");
    await expect(client.getFigures()).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR" });

    fetchMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    await expect(client.getFigures()).rejects.toMatchObject({ name: "AbortError" });
  });
});
