import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthClient, StaffUser } from "../api/auth";
import { AuthProvider } from "../auth/AuthContext";
import { saveFile } from "../saveFile";
import { CsvDownloadButton } from "./CsvDownloadButton";

vi.mock("../saveFile", () => ({ saveFile: vi.fn() }));

const MANAGER_USER: StaffUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "manager@welead.org",
  role: "MANAGER",
};

const getCurrentUser = vi.fn<AuthClient["getCurrentUser"]>();

const AUTH_CLIENT: AuthClient = {
  getCurrentUser,
  login: vi.fn<AuthClient["login"]>(),
  logout: vi.fn<AuthClient["logout"]>(),
};

const CSV_TEXT = "ref,fullName\r\nd_8fK2xQ9mLp3T,Maria K.\r\n";

function csvResponse(headers: Record<string, string> = {}): Response {
  return new Response(CSV_TEXT, {
    headers: { "Content-Type": "text/csv; charset=utf-8", ...headers },
  });
}

function mockFetch() {
  return vi.spyOn(globalThis, "fetch");
}

async function clickExport() {
  const user = userEvent.setup();
  render(
    <AuthProvider client={AUTH_CLIENT} initialUser={MANAGER_USER}>
      <CsvDownloadButton path="/admin/donations/export" name="donations" />
    </AuthProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Export CSV" }));
  return user;
}

describe("CsvDownloadButton", () => {
  beforeEach(() => {
    vi.mocked(saveFile).mockClear();
    getCurrentUser.mockReset().mockResolvedValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("downloads the file from the given path under the API's file name", async () => {
    const fetchMock = mockFetch().mockResolvedValueOnce(
      csvResponse({
        "Content-Disposition": 'attachment; filename="donations-2026-12-26.csv"',
      }),
    );
    await clickExport();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/donations/export",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    const [fileName, content] = vi.mocked(saveFile).mock.calls[0]!;
    expect(fileName).toBe("donations-2026-12-26.csv");
    expect(content.size).toBe(CSV_TEXT.length);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses a dated file name when the API sends none", async () => {
    mockFetch().mockResolvedValueOnce(csvResponse());
    await clickExport();

    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveFile).mock.calls[0]![0]).toMatch(
      /^donations-\d{4}-\d{2}-\d{2}\.csv$/,
    );
  });

  it.each([
    [404, "Can't reach the server. Try again later."],
    [502, "Can't reach the server. Try again later."],
    [403, "You don't have access to this export."],
    [500, "The export failed. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    mockFetch().mockResolvedValueOnce(new Response("{}", { status }));
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("checks the session again when it has ended", async () => {
    mockFetch().mockResolvedValueOnce(new Response("{}", { status: 401 }));
    await clickExport();

    await waitFor(() => expect(getCurrentUser).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("explains when the server is offline", async () => {
    mockFetch().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Can't reach the server.",
    );
  });

  it("does not download an answer that is not a CSV", async () => {
    mockFetch().mockResolvedValueOnce(
      new Response("<!doctype html>", {
        headers: { "Content-Type": "text/html" },
      }),
    );
    await clickExport();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The export failed. Please try again.",
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("closes the message, and clears it when the next export works", async () => {
    mockFetch()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(csvResponse());
    const user = await clickExport();

    await user.click(
      await screen.findByRole("button", { name: "Close message" }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("is busy while the export runs", async () => {
    let finish: (response: Response) => void = () => {};
    mockFetch().mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    await clickExport();

    const button = screen.getByRole("button", { name: "Export CSV" });
    expect(button).toBeDisabled();
    finish(csvResponse());
    await waitFor(() => expect(button).toBeEnabled());
  });
});
