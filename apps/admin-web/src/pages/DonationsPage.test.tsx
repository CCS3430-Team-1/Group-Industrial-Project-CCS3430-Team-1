import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthClient, StaffUser } from "../api/auth";
import { fetchCsv } from "../api/csv";
import { fetchDonations } from "../api/donations";
import { ListApiError } from "../api/list";
import { AuthProvider } from "../auth/AuthContext";
import type { Donation, DonationList } from "../types";
import { DonationsPage } from "./DonationsPage";

vi.mock("../api/donations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/donations")>()),
  fetchDonations: vi.fn(),
}));

vi.mock("../api/csv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/csv")>()),
  fetchCsv: vi.fn(),
}));

vi.mock("../saveFile", () => ({ saveFile: vi.fn() }));

const MANAGER_USER: StaffUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "manager@welead.org",
  role: "MANAGER",
};

const DONATION: Donation = {
  ref: "d_8fK2xQ9mLp3T",
  createdAt: "2026-12-01T23:30:00.000Z",
  paidAt: null,
  fullName: "Maria K.",
  email: "maria.k@example.org",
  amountCents: 123450,
  type: "ONE_OFF",
  status: "CANCELLED",
  newsletterOptIn: true,
};

const fetchMock = vi.mocked(fetchDonations);

function createList(overrides: Partial<DonationList> = {}): DonationList {
  return { items: [DONATION], page: 1, pageSize: 25, total: 1, ...overrides };
}

function renderPage() {
  const client: AuthClient = {
    getCurrentUser: vi
      .fn<AuthClient["getCurrentUser"]>()
      .mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>(),
    logout: vi.fn<AuthClient["logout"]>(),
  };
  render(
    <AuthProvider client={client} initialUser={MANAGER_USER}>
      <DonationsPage />
    </AuthProvider>,
  );
  return { client };
}

describe("DonationsPage", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(createList());
  });

  it("shows a loading message, then the donations in a readable form", async () => {
    renderPage();
    expect(screen.getByText("Loading donations...")).toBeInTheDocument();

    const row = (await screen.findByText("Maria K.")).closest("tr");
    expect(row).toHaveTextContent("01 Dec 2026");
    expect(row).toHaveTextContent("d_8fK2xQ9mLp3T");
    expect(row).toHaveTextContent("maria.k@example.org");
    expect(row).toHaveTextContent("One-off");
    expect(row).toHaveTextContent("€1,234.50");
    expect(row).toHaveTextContent("CANCELLED");
  });

  it("shows a message when nothing matches", async () => {
    fetchMock.mockResolvedValue(createList({ items: [], total: 0 }));
    renderPage();

    expect(await screen.findByText("No matching donations.")).toBeInTheDocument();
    expect(screen.getByText("0–0 / 0")).toBeInTheDocument();
  });

  it("sends one request after typing and goes back to page 1", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async ({ page }) =>
      createList({ page, total: 60 }),
    );
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Page 3" }));
    expect(await screen.findByText("51–60 / 60")).toBeInTheDocument();
    fetchMock.mockClear();

    await user.type(screen.getByLabelText("Search"), " maria ");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]?.[0]).toMatchObject({
      search: "maria",
      page: 1,
    });
  });

  it("combines status, type and date filters", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Maria K.");

    await user.selectOptions(screen.getByLabelText("Status"), "CANCELLED");
    await user.selectOptions(screen.getByLabelText("Type"), "ONE_OFF");
    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("To date"), {
      target: { value: "2026-12-03" },
    });

    await waitFor(() =>
      expect(fetchMock.mock.lastCall?.[0]).toMatchObject({
        status: "CANCELLED",
        type: "ONE_OFF",
        fromDate: "2026-12-01",
        toDate: "2026-12-03",
      }),
    );
  });

  it.each([
    ["2026-12-05", "2026-12-01", "The to date can't be before the from date."],
    ["0020-12-05", "", "Enter a year like 2026."],
  ])(
    "explains wrong dates (%s to %s) without asking the API",
    async (fromDate, toDate, message) => {
      renderPage();
      await screen.findByText("Maria K.");
      fetchMock.mockClear();

      fireEvent.change(screen.getByLabelText("From date"), {
        target: { value: fromDate },
      });
      fireEvent.change(screen.getByLabelText("To date"), {
        target: { value: toDate },
      });

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("exports every donation that matches the filters", async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCsv).mockResolvedValue({
      fileName: "donations.csv",
      content: new Blob(),
    });
    renderPage();
    await screen.findByText("Maria K.");

    await user.selectOptions(screen.getByLabelText("Status"), "CANCELLED");
    await waitFor(() =>
      expect(fetchMock.mock.lastCall?.[0].status).toBe("CANCELLED"),
    );
    await user.click(screen.getByRole("button", { name: "Export CSV" }));

    expect(fetchCsv).toHaveBeenCalledWith(
      "/admin/donations/export?status=CANCELLED",
      "donations",
    );
  });

  it("switches the export off when nothing matches", async () => {
    fetchMock.mockResolvedValue(createList({ items: [], total: 0 }));
    renderPage();

    await screen.findByText("No matching donations.");
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  });

  it("changes the page and the number of rows", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async ({ page, pageSize }) =>
      createList({ page, pageSize, total: 60 }),
    );
    renderPage();

    expect(await screen.findByText("1–25 / 60")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("26–50 / 60")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Rows per page"), "100");
    expect(await screen.findByText("1–60 / 60")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("explains a failed request and loads the list on a second try", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new ListApiError(0));
    renderPage();

    expect(
      await screen.findByText(/Can't reach the server\./),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Maria K.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("checks the session again when the API answers 401", async () => {
    fetchMock.mockRejectedValueOnce(new ListApiError(401));
    const { client } = renderPage();

    await waitFor(() => expect(client.getCurrentUser).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ignores an old answer that arrives after a newer one", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Maria K.");

    let sendOldAnswer: (list: DonationList) => void = () => {};
    fetchMock.mockImplementationOnce(
      () => new Promise((resolve) => (sendOldAnswer = resolve)),
    );
    await user.selectOptions(screen.getByLabelText("Status"), "PENDING");
    await waitFor(() =>
      expect(fetchMock.mock.lastCall?.[0].status).toBe("PENDING"),
    );

    fetchMock.mockResolvedValueOnce(
      createList({ items: [{ ...DONATION, fullName: "Anna D." }] }),
    );
    await user.selectOptions(screen.getByLabelText("Status"), "FAILED");
    expect(await screen.findByText("Anna D.")).toBeInTheDocument();

    sendOldAnswer(createList({ items: [{ ...DONATION, fullName: "Old D." }] }));
    await Promise.resolve();
    expect(screen.queryByText("Old D.")).not.toBeInTheDocument();
    expect(screen.getByText("Anna D.")).toBeInTheDocument();
  });
});
