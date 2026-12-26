import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, type AuthClient, type StaffUser } from "../api/auth";
import { reportsApi, type ReportFigures } from "../api/reportsClient";
import { AuthProvider } from "../auth/AuthContext";
import { saveFile } from "../saveFile";
import { ReportsPage } from "./ReportsPage";

vi.mock("../saveFile", () => ({ saveFile: vi.fn() }));

const REPORTER_USER: StaffUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "reporter@welead.org",
  role: "REPORTER",
};

const FIGURES: ReportFigures = {
  totals: {
    totalAmountCents: 31200,
    donationCount: 6,
    averageAmountCents: 5200,
  },
  months: [
    { month: "2026-10", amountCents: 10000, count: 2 },
    { month: "2026-11", amountCents: 10000, count: 1 },
    { month: "2026-12", amountCents: 11200, count: 3 },
  ],
  split: {
    oneOff: { count: 4, amountCents: 21200 },
    monthly: { count: 2, amountCents: 10000 },
  },
};

const NO_FIGURES: ReportFigures = {
  totals: { totalAmountCents: 0, donationCount: 0, averageAmountCents: 0 },
  months: [],
  split: {
    oneOff: { count: 0, amountCents: 0 },
    monthly: { count: 0, amountCents: 0 },
  },
};

const getFigures = vi.spyOn(reportsApi, "getFigures");

function renderPage() {
  const client: AuthClient = {
    getCurrentUser: vi
      .fn<AuthClient["getCurrentUser"]>()
      .mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>(),
    logout: vi.fn<AuthClient["logout"]>(),
  };
  render(
    <AuthProvider client={client} initialUser={REPORTER_USER}>
      <ReportsPage />
    </AuthProvider>,
  );
  return client;
}

describe("ReportsPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date("2026-12-26T12:00:00Z"),
      toFake: ["Date"],
    });
    getFigures.mockReset().mockResolvedValue(FIGURES);
    vi.mocked(saveFile).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the totals from the API with the change this month", async () => {
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Loading figures...");

    const total = await screen.findByText("Total donated");
    expect(total.nextElementSibling).toHaveTextContent("€312.00");
    expect(screen.getByText("+12% this month")).toBeInTheDocument();
    expect(
      screen.getByText("Donations", { selector: "p" }).nextElementSibling,
    ).toHaveTextContent("6");
    expect(
      screen.getByText("Average donation").nextElementSibling,
    ).toHaveTextContent("€52.00");
    expect(screen.queryByText(/sample/i)).not.toBeInTheDocument();
  });

  it("shows both charts and the months they cover", async () => {
    renderPage();

    const trend = await screen.findByRole("figure", { name: /^Monthly trend/ });
    expect(trend.querySelector("svg")).toBeInTheDocument();
    expect(trend).toHaveAccessibleName(
      expect.stringContaining("Dec 2026: €112.00 from 3 donations"),
    );
    expect(screen.getByText("Oct 2026 – Dec 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("figure", { name: /^One-off vs recurring/ }),
    ).toHaveAccessibleName(
      expect.stringContaining("Monthly: €100.00 from 2 donations"),
    );
  });

  it("lists the figures of every month, newest first", async () => {
    renderPage();

    const table = await screen.findByRole("table", {
      name: "Donations and amount per month",
    });
    const rows = within(table)
      .getAllByRole("row")
      .map((row) =>
        Array.from(row.children, (cell) => cell.textContent).join(" "),
      );
    expect(rows).toEqual([
      "Month Donations Amount",
      "Dec 2026 3 €112.00",
      "Nov 2026 1 €100.00",
      "Oct 2026 2 €100.00",
    ]);
  });

  it("offers one export and no edit actions", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("month\r\n", {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="monthly-report-2026-12-26.csv"',
        },
      }),
    );
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveFile).mock.calls[0]?.[0]).toBe(
      "monthly-report-2026-12-26.csv",
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/reports/export");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it("explains when there are no donations yet", async () => {
    getFigures.mockResolvedValue(NO_FIGURES);
    renderPage();

    expect(await screen.findByText("No donations yet")).toBeInTheDocument();
    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText(/this month/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("explains a lost connection and loads on a second try", async () => {
    const user = userEvent.setup();
    getFigures.mockRejectedValueOnce(
      new AuthApiError(0, "NETWORK_ERROR", "Unable to reach the server."),
    );
    renderPage();

    expect(await screen.findByText(/Can't reach the server/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("€312.00")).toBeInTheDocument();
  });

  it("checks the session again when it has ended", async () => {
    getFigures.mockRejectedValueOnce(
      new AuthApiError(401, "UNAUTHORIZED", "Please sign in."),
    );
    const client = renderPage();

    await waitFor(() => expect(client.getCurrentUser).toHaveBeenCalled());
  });
});
