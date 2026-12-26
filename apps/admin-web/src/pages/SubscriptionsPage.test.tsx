import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthClient, StaffUser } from "../api/auth";
import { ApiError } from "../api/request";
import { fetchSubscriptions, stopSubscription } from "../api/subscriptions";
import { AuthProvider } from "../auth/AuthContext";
import type { Subscription, SubscriptionList } from "../types";
import { SubscriptionsPage } from "./SubscriptionsPage";

vi.mock("../api/subscriptions", () => ({
  fetchSubscriptions: vi.fn(),
  stopSubscription: vi.fn(),
}));

const MANAGER_USER: StaffUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "manager@welead.org",
  role: "MANAGER",
};

const SUBSCRIPTION: Subscription = {
  id: "33333333-3333-4333-8333-333333333333",
  fullName: "Maria K.",
  email: "maria.k@example.org",
  amountCents: 2000,
  startedAt: "2026-10-31T08:00:00.000Z",
  nextChargeOn: "2026-12-31",
};

const STOP = "Stop the monthly donation of Maria K.";

const fetchMock = vi.mocked(fetchSubscriptions);
const stopMock = vi.mocked(stopSubscription);

function createList(
  overrides: Partial<SubscriptionList> = {},
): SubscriptionList {
  return {
    items: [SUBSCRIPTION],
    page: 1,
    pageSize: 25,
    total: 1,
    ...overrides,
  };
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
      <SubscriptionsPage />
    </AuthProvider>,
  );
  return { client };
}

describe("SubscriptionsPage", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(createList());
    stopMock.mockReset().mockResolvedValue(undefined);
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  it("shows who gives how much, since when, and the next payment", async () => {
    renderPage();
    expect(screen.getByText("Loading monthly donations...")).toBeInTheDocument();

    const row = (await screen.findByText("Maria K.")).closest("tr");
    expect(row).toHaveTextContent("maria.k@example.org");
    expect(row).toHaveTextContent("€20.00");
    expect(row).toHaveTextContent("31 Oct 2026");
    expect(row).toHaveTextContent("31 Dec 2026");
  });

  it("searches by name or e-mail", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Maria K.");
    fetchMock.mockClear().mockResolvedValue(createList({ items: [], total: 0 }));

    await user.type(screen.getByLabelText("Search"), "eleni");

    expect(
      await screen.findByText("No matching monthly donations."),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([query]) => query)).toEqual([
      { search: "eleni", page: 1, pageSize: 25 },
    ]);
  });

  it("stops a monthly donation after a confirmation and loads the list again", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: STOP }));
    const dialog = screen.getByRole("dialog", { name: `${STOP}?` });
    expect(dialog).toHaveTextContent(
      "No more payments of €20.00 will be taken from maria.k@example.org",
    );
    expect(stopMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(createList({ items: [], total: 0 }));
    await user.click(
      within(dialog).getByRole("button", { name: "Stop donation" }),
    );

    expect(stopMock).toHaveBeenCalledExactlyOnceWith(SUBSCRIPTION.id);
    expect(
      await screen.findByText("No matching monthly donations."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "The monthly donation of Maria K. is stopped.",
    );
    expect(screen.getByRole("status").parentElement).toHaveFocus();
  });

  it("stops nothing after Go back", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: STOP }));
    await user.click(screen.getByRole("button", { name: "Go back" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(stopMock).not.toHaveBeenCalled();
    expect(screen.getByText("Maria K.")).toBeInTheDocument();
  });

  it("explains a failure and keeps the donation on the list", async () => {
    const user = userEvent.setup();
    stopMock.mockRejectedValueOnce(new ApiError(500));
    renderPage();
    await user.click(await screen.findByRole("button", { name: STOP }));
    await user.click(screen.getByRole("button", { name: "Stop donation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to stop this monthly donation",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: STOP })).toBeEnabled();
  });
});
