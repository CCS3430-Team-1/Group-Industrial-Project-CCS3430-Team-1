import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

async function renderPage() {
  const client: AuthClient = {
    getCurrentUser: vi
      .fn<AuthClient["getCurrentUser"]>()
      .mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>(),
    logout: vi.fn<AuthClient["logout"]>(),
  };
  render(
    <AuthProvider client={client} initialUser={MANAGER_USER}>
      <ContentPage />
    </AuthProvider>,
  );
  await screen.findByLabelText("Why donate");
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function clickSave() {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

describe("ContentPage", () => {
  beforeEach(() => {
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
    const confirm = vi.spyOn(window, "confirm");
    await renderPage();

    fill("Why donate", "New text");
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();
    clickSave();

    expect(await screen.findByText(/^Saved\. The donation/)).toBeInTheDocument();
    expect(saveMock).toHaveBeenCalledWith({ ...CONTENT, whyDonate: "New text" });
    expect(confirm).not.toHaveBeenCalled();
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
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    await renderPage();

    fill("IBAN", "gr08 0140 6610 6610 0200 2033 847");
    clickSave();
    expect(confirm.mock.calls[0]?.[0]).toContain(
      "New: GR08 0140 6610 6610 0200 2033 847",
    );
    expect(saveMock).not.toHaveBeenCalled();

    clickSave();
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
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    await renderPage();
    fill("Why donate", "New text");

    await user.selectOptions(screen.getByLabelText("Language"), "el");
    expect(screen.getByLabelText("Language")).toHaveValue("en");
    expect(screen.getByLabelText("Why donate")).toHaveValue("New text");

    await user.selectOptions(screen.getByLabelText("Language"), "el");
    expect(await screen.findByLabelText("Why donate")).toHaveValue("Why text");
    expect(fetchMock.mock.lastCall?.[0]).toBe("el");
    expect(confirm).toHaveBeenCalledTimes(2);

    await user.selectOptions(screen.getByLabelText("Language"), "en");
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("loads the content on a second try", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new ApiError(500));
    render(
      <AuthProvider initialUser={MANAGER_USER}>
        <ContentPage />
      </AuthProvider>,
    );

    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Why donate")).toHaveValue("Why text");
  });
});
