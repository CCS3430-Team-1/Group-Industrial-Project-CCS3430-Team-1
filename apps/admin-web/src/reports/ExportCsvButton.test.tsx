import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadFile } from "./downloadFile";
import { ExportCsvButton } from "./ExportCsvButton";

vi.mock("./downloadFile", () => ({ downloadFile: vi.fn() }));

const CSV_TEXT = "month,oneOffCount,oneOffAmountCents,monthlyCount,monthlyAmountCents\n2026-11,18,91500,8,36500\n";

function csvResponse(headers: Record<string, string> = {}): Response {
  return new Response(CSV_TEXT, { headers: { "Content-Type": "text/csv; charset=utf-8", ...headers } });
}

function mockFetch() {
  return vi.spyOn(globalThis, "fetch");
}

async function clickExport() {
  const user = userEvent.setup();
  render(<ExportCsvButton />);
  await user.click(screen.getByRole("button", { name: "Export CSV" }));
  return user;
}

describe("ExportCsvButton", () => {
  beforeEach(() => {
    vi.mocked(downloadFile).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("downloads the CSV from the agreed path with the API's file name", async () => {
    const fetchMock = mockFetch().mockResolvedValueOnce(
      csvResponse({ "Content-Disposition": 'attachment; filename="report-2026-12-26.csv"' }),
    );
    await clickExport();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/reports/export",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(downloadFile).toHaveBeenCalledTimes(1);
    const [fileName, content] = vi.mocked(downloadFile).mock.calls[0]!;
    expect(fileName).toBe("report-2026-12-26.csv");
    expect(content.size).toBe(CSV_TEXT.length);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses a dated file name when the API sends none", async () => {
    mockFetch().mockResolvedValueOnce(csvResponse());
    await clickExport();

    expect(vi.mocked(downloadFile).mock.calls[0]![0]).toMatch(/^donation-report-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it.each([
    [404, "Can't reach the reporting API. Try again later."],
    [502, "Can't reach the reporting API. Try again later."],
    [401, "Your session has ended. Please sign in again."],
    [403, "You don't have access to this export."],
    [500, "The export failed. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    mockFetch().mockResolvedValueOnce(new Response("{}", { status }));
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(downloadFile).not.toHaveBeenCalled();
  });

  it("explains when the API is offline", async () => {
    mockFetch().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the reporting API.");
  });

  it("does not download an answer that is not a CSV", async () => {
    mockFetch().mockResolvedValueOnce(
      new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }),
    );
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent("The export failed. Please try again.");
    expect(downloadFile).not.toHaveBeenCalled();
  });

  it("closes the message with the close button", async () => {
    mockFetch().mockResolvedValueOnce(new Response("{}", { status: 404 }));
    const user = await clickExport();

    await user.click(await screen.findByRole("button", { name: "Close message" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the message when the next export works", async () => {
    mockFetch()
      .mockResolvedValueOnce(new Response("{}", { status: 404 }))
      .mockResolvedValueOnce(csvResponse());
    const user = await clickExport();
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(downloadFile).toHaveBeenCalledTimes(1);
  });

  it("is busy while the export runs", async () => {
    let finish: (response: Response) => void = () => {};
    mockFetch().mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await clickExport();

    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
    finish(csvResponse());
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "Export CSV" })).toBeEnabled());
  });
});
