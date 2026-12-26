import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthClient, StaffUser } from "../api/auth";
import { fetchCsv } from "../api/csv";
import { ApiError } from "../api/request";
import { fetchOptIns, removeOptIn } from "../api/optIns";
import { AuthProvider } from "../auth/AuthContext";
import type { OptIn, OptInList } from "../types";
import { OptInsPage } from "./OptInsPage";

vi.mock("../api/optIns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/optIns")>()),
  fetchOptIns: vi.fn(),
  removeOptIn: vi.fn(),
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

const OPT_IN: OptIn = {
  fullName: "Maria K.",
  email: "maria.k@example.org",
  optInAt: "2026-11-03T08:00:00.000Z",
};

const fetchMock = vi.mocked(fetchOptIns);
const removeMock = vi.mocked(removeOptIn);

function createList(overrides: Partial<OptInList> = {}): OptInList {
  return { items: [OPT_IN], page: 1, pageSize: 25, total: 1, ...overrides };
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
      <OptInsPage />
    </AuthProvider>,
  );
  return { client };
}

describe("OptInsPage", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(createList());
    removeMock.mockReset().mockResolvedValue(undefined);
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  it("shows a loading message, then who opted in and when", async () => {
    renderPage();
    expect(screen.getByText("Loading opt-ins...")).toBeInTheDocument();

    const row = (await screen.findByText("Maria K.")).closest("tr");
    expect(row).toHaveTextContent("maria.k@example.org");
    expect(row).toHaveTextContent("03 Nov 2026");
  });

  it("sends one request after typing and goes back to page 1", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async ({ page }) =>
      createList({ page, total: 60 }),
    );
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Page 2" }));
    expect(await screen.findByText("26–50 / 60")).toBeInTheDocument();
    fetchMock.mockClear();

    await user.type(screen.getByLabelText("Search"), " maria ");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]?.[0]).toEqual({
      search: "maria",
      page: 1,
      pageSize: 25,
    });
  });

  it("changes the number of rows", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async ({ page, pageSize }) =>
      createList({ page, pageSize, total: 60 }),
    );
    renderPage();
    await screen.findByText("1–25 / 60");

    await user.selectOptions(screen.getByLabelText("Rows per page"), "50");
    expect(await screen.findByText("1–50 / 60")).toBeInTheDocument();
  });

  it("exports the full list, also when a search has no results", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(createList({ items: [], total: 0 }));
    vi.mocked(fetchCsv).mockResolvedValue({
      fileName: "opt-ins.csv",
      content: new Blob(),
    });
    renderPage();
    await screen.findByText("No matching opt-ins.");

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(fetchCsv).toHaveBeenCalledWith("/admin/opt-ins/export", "opt-ins");
  });

  it("explains a failed request and loads the list on a second try", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new ApiError(500));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load opt-ins",
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Maria K.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("removes a person after a confirmation and loads the list again", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Remove Maria K." }),
    );
    const dialog = screen.getByRole("dialog", { name: "Remove Maria K.?" });
    expect(dialog).toHaveTextContent("maria.k@example.org will leave this list");
    expect(removeMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(createList({ items: [], total: 0 }));
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));

    expect(removeMock).toHaveBeenCalledExactlyOnceWith("maria.k@example.org");
    expect(await screen.findByText("No matching opt-ins.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Maria K. is off the list.",
    );
    expect(screen.getByRole("status").parentElement).toHaveFocus();
  });

  it("removes nobody after Cancel", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Remove Maria K." }),
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(removeMock).not.toHaveBeenCalled();
    expect(screen.getByText("Maria K.")).toBeInTheDocument();
  });

  it("goes back a page when the last person on it is removed", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async ({ page }) =>
      createList({ page, total: 26 }),
    );
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Page 2" }));
    await screen.findByText("26–26 / 26");

    await user.click(screen.getByRole("button", { name: "Remove Maria K." }));
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(fetchMock.mock.lastCall?.[0]).toMatchObject({ page: 1 }),
    );
  });

  it("explains a failed removal and keeps the person on the list", async () => {
    const user = userEvent.setup();
    removeMock.mockRejectedValueOnce(new ApiError(0));
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Remove Maria K." }),
    );
    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Can't reach the server",
    );
    expect(screen.getByRole("alert").parentElement).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Remove Maria K." }),
    ).toBeEnabled();
  });

  it("checks the session again when a removal answers 401", async () => {
    const user = userEvent.setup();
    removeMock.mockRejectedValueOnce(new ApiError(401));
    const { client } = renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Remove Maria K." }),
    );
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(client.getCurrentUser).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("checks the session again when the API answers 401", async () => {
    fetchMock.mockRejectedValueOnce(new ApiError(401));
    const { client } = renderPage();

    await waitFor(() => expect(client.getCurrentUser).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
