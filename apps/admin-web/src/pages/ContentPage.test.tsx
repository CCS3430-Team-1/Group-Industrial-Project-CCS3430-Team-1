import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthClient, StaffUser } from "../api/auth";
import { fetchContent, saveContent } from "../api/content";
import { ApiError } from "../api/request";
import { AuthProvider } from "../auth/AuthContext";
import type { PageContent } from "../types";
import { ContentPage } from "./ContentPage";

vi.mock("../api/content", () => ({
  fetchContent: vi.fn(),
  saveContent: vi.fn(),
}));

const MANAGER_USER: StaffUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "manager@welead.org",
  role: "MANAGER",
};

const CONTENT: PageContent = {
  locale: "en",
  whyDonate: "Why text",
  impactNumbers: [
    { value: "3 in 4", label: "graduates in tech" },
    { value: "9,500+", label: "people online" },
  ],
  iban: "GR1601101250000000012300695",
  accountHolder: "WE LEAD",
};

const NEW_IBAN = "GR0801406610661002002033847";

const fetchMock = vi.mocked(fetchContent);
const saveMock = vi.mocked(saveContent);

function renderContentPage(client?: AuthClient) {
  const router = createMemoryRouter(
    [
      {
        path: "/content",
        element: (
          <>
            <Link to="/donations">Donations</Link>
            <ContentPage />
          </>
        ),
      },
      { path: "/donations", element: <p>Donations page</p> },
    ],
    { initialEntries: ["/donations", "/content"] },
  );
  render(
    <AuthProvider client={client} initialUser={MANAGER_USER}>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

async function renderPage() {
  const client: AuthClient = {
    getCurrentUser: vi
      .fn<AuthClient["getCurrentUser"]>()
      .mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>(),
    logout: vi.fn<AuthClient["logout"]>(),
  };
  const router = renderContentPage(client);
  await screen.findByLabelText("Why donate");
  return router;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function clickSave() {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

function clickInDialog(title: string, button: string) {
  const dialog = screen.getByRole("dialog", { name: title });
  fireEvent.click(within(dialog).getByRole("button", { name: button }));
}

function expectNoDialog() {
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
}

describe("ContentPage", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    fetchMock
      .mockReset()
      .mockImplementation(async (locale) => ({ ...CONTENT, locale }));
    saveMock.mockReset().mockImplementation(async (content) => content);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fills the form with the current content", async () => {
    await renderPage();

    expect(screen.getByLabelText("Why donate")).toHaveValue("Why text");
    expect(screen.getByLabelText("Impact number 1")).toHaveValue("3 in 4");
    expect(screen.getByLabelText("Description 2")).toHaveValue("people online");
    expect(screen.getByLabelText("IBAN")).toHaveValue(
      "GR16 0110 1250 0000 0001 2300 695",
    );
    expect(screen.getByLabelText("Account holder")).toHaveValue("WE LEAD");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("saves a new text without asking about the IBAN", async () => {
    await renderPage();

    fill("Why donate", "New text");
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();
    clickSave();

    expect(await screen.findByText(/^Saved\. The donation/)).toBeInTheDocument();
    expect(saveMock).toHaveBeenCalledWith({ ...CONTENT, whyDonate: "New text" });
    expectNoDialog();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("leaves out an impact number when both boxes are empty", async () => {
    await renderPage();

    fill("Impact number 1", "");
    fill("Description 1", "");
    clickSave();

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock.mock.calls[0]?.[0].impactNumbers).toEqual([
      { value: "9,500+", label: "people online" },
    ]);
  });

  it("asks before changing the IBAN and tidies it", async () => {
    await renderPage();

    fill("IBAN", "gr08 0140 6610 6610 0200 2033 847");
    clickSave();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "New: GR08 0140 6610 6610 0200 2033 847",
    );
    clickInDialog("Change the bank account?", "Keep editing");
    expectNoDialog();
    expect(saveMock).not.toHaveBeenCalled();

    clickSave();
    clickInDialog("Change the bank account?", "Change account");
    expect(
      await screen.findByText(
        "Saved. Make sure the Greek page has the same IBAN.",
      ),
    ).toBeInTheDocument();
    expect(saveMock).toHaveBeenCalledWith({ ...CONTENT, iban: NEW_IBAN });
  });

  it("shows each problem from the API at the right box and keeps the text", async () => {
    saveMock.mockRejectedValueOnce(
      new ApiError(400, [
        { field: "whyDonate", message: "Must not be empty." },
        { field: "impactNumbers.0.label", message: "Must be shorter." },
      ]),
    );
    await renderPage();

    fill("Why donate", "");
    fill("Impact number 1", "");
    fill("Description 1", "");
    fill("Description 2", "too long");
    clickSave();

    expect(await screen.findByText("Unable to save")).toBeInTheDocument();
    expect(screen.getByLabelText("Why donate")).toBeInvalid();
    expect(screen.getByLabelText("Description 2")).toBeInvalid();
    expect(screen.getByLabelText("Description 2")).toHaveValue("too long");
    expect(screen.getByLabelText("Description 1")).toBeValid();
  });

  it.each([
    [0, /Can't reach the server\./],
    [401, /Your session has ended\./],
    [500, /Something went wrong\./],
  ])("explains a failed save with status %i and keeps the text", async (status, message) => {
    saveMock.mockRejectedValueOnce(new ApiError(status));
    await renderPage();

    fill("Why donate", "New text");
    clickSave();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Why donate")).toHaveValue("New text");
  });

  it("warns before switching language with unsaved changes", async () => {
    const user = userEvent.setup();
    await renderPage();
    fill("Why donate", "New text");

    await user.selectOptions(screen.getByLabelText("Language"), "el");
    clickInDialog("Switch language?", "Keep editing");
    expect(screen.getByLabelText("Language")).toHaveValue("en");
    expect(screen.getByLabelText("Why donate")).toHaveValue("New text");

    await user.selectOptions(screen.getByLabelText("Language"), "el");
    clickInDialog("Switch language?", "Switch language");
    expect(await screen.findByLabelText("Why donate")).toHaveValue("Why text");
    expect(fetchMock.mock.lastCall?.[0]).toBe("el");

    await user.selectOptions(screen.getByLabelText("Language"), "en");
    expectNoDialog();
  });

  it("warns before opening another page with unsaved changes", async () => {
    const user = userEvent.setup();
    await renderPage();
    fill("Why donate", "New text");

    await user.click(screen.getByRole("link", { name: "Donations" }));
    clickInDialog("Leave this page?", "Keep editing");
    expectNoDialog();
    expect(screen.getByLabelText("Why donate")).toHaveValue("New text");

    await user.click(screen.getByRole("link", { name: "Donations" }));
    clickInDialog("Leave this page?", "Leave page");
    expect(await screen.findByText("Donations page")).toBeInTheDocument();
  });

  it("warns when the browser goes back with unsaved changes", async () => {
    const router = await renderPage();
    fill("Why donate", "New text");

    await act(() => router.navigate(-1));
    fireEvent(
      await screen.findByRole("dialog"),
      new Event("cancel", { cancelable: true }),
    );
    expectNoDialog();
    expect(router.state.location.pathname).toBe("/content");
    expect(screen.getByLabelText("Why donate")).toHaveValue("New text");
  });

  it("opens another page without a warning when everything is saved", async () => {
    const user = userEvent.setup();
    await renderPage();

    fill("Why donate", "New text");
    clickSave();
    await screen.findByText(/^Saved\. The donation/);
    await user.click(screen.getByRole("link", { name: "Donations" }));

    expect(await screen.findByText("Donations page")).toBeInTheDocument();
    expectNoDialog();
  });

  it("warns before closing the tab only with unsaved changes", async () => {
    await renderPage();
    const closeTab = () =>
      fireEvent(window, new Event("beforeunload", { cancelable: true }));

    expect(closeTab()).toBe(true);
    fill("Why donate", "New text");
    expect(closeTab()).toBe(false);
    fill("Why donate", CONTENT.whyDonate);
    expect(closeTab()).toBe(true);
  });

  it("loads the content on a second try", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new ApiError(500));
    renderContentPage();

    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Why donate")).toHaveValue("Why text");
  });
});
