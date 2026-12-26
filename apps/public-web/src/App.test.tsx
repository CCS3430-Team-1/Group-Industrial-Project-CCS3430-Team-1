import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { routes } from "./App";
import i18n from "./i18n";
import { LANGUAGE_STORAGE_KEY } from "./i18n/languages";
import { paths } from "./routes";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const heading = () => screen.getByRole("heading", { level: 1 });

describe("routing", () => {
  it("sends / to the donation page", async () => {
    const router = renderAt(paths.home);
    expect(await screen.findByRole("heading", { level: 1, name: "Empowering women to lead in tech." })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.donation);
  });

  it.each([
    [paths.thankYou, "Thank you for supporting WE LEAD!"],
    [paths.failed, "Payment could not be completed"],
    [paths.cancelled, "Donation cancelled"],
    [`${paths.vivaSuccess}?t=abc&s=1234567890123456`, "Confirming your donation…"],
    [`${paths.vivaFailure}?s=1234567890123456`, "Confirming your donation…"],
    [paths.vivaSuccess, "We couldn’t find this donation"],
    [`${paths.stubReturn}?ref=abc&s=1234567890123456`, "Confirming your donation…"],
    [paths.privacy, "Privacy notice"],
    ["/no-such-page", "Page not found"],
  ])("%s shows “%s”", (path, title) => {
    renderAt(path);
    expect(heading()).toHaveTextContent(title);
  });

  it("wraps every page in the WE LEAD header and footer", () => {
    renderAt(paths.donation);
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /WE LEAD/ })).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent(`© ${new Date().getFullYear()} WE LEAD`);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute("href", "#wl-main-content");
  });

  it("links to the privacy notice in the footer of every page", () => {
    renderAt(paths.failed);
    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: "Privacy notice" })).toHaveAttribute("href", paths.privacy);
  });

  it("links the result pages back to the donation form", () => {
    renderAt(paths.cancelled);
    expect(screen.getByRole("link", { name: "Return to donation form" })).toHaveAttribute("href", paths.donation);
  });
});

describe("document", () => {
  it("sets the page language and title from the translations", () => {
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("Donate | WE LEAD");
  });

  it.each([
    [paths.thankYou, "Thank you for supporting WE LEAD! | WE LEAD"],
    [paths.failed, "Payment could not be completed | WE LEAD"],
    [paths.cancelled, "Donation cancelled | WE LEAD"],
    [paths.vivaSuccess, "We couldn’t find this donation | WE LEAD"],
    [paths.cancelMonthly, "This link doesn’t work | WE LEAD"],
    [paths.privacy, "Privacy notice | WE LEAD"],
    ["/no-such-page", "Page not found | WE LEAD"],
    [paths.donation, "Donate | WE LEAD"],
  ])("%s has the title “%s”", (path, title) => {
    renderAt(path);
    expect(document.title).toBe(title);
  });

  it("moves the focus to the heading of the next page, not of the first one", async () => {
    renderAt(paths.cancelled);
    expect(heading()).not.toHaveFocus();
    await userEvent.click(screen.getByRole("link", { name: "Return to donation form" }));
    await waitFor(() => expect(heading()).toHaveTextContent("Empowering women to lead in tech."));
    expect(heading()).toHaveFocus();
  });
});

describe("Greek", () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage("en"));
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  });

  it("changes the page, its title and its language, and is remembered", async () => {
    renderAt(paths.failed);
    await userEvent.click(screen.getByRole("button", { name: "Ελληνικά" }));

    expect(heading()).toHaveTextContent("Η πληρωμή δεν ολοκληρώθηκε");
    expect(document.title).toBe("Η πληρωμή δεν ολοκληρώθηκε | WE LEAD");
    expect(document.documentElement.lang).toBe("el");
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("el");

    await userEvent.click(screen.getByRole("button", { name: "English" }));
    expect(heading()).toHaveTextContent("Payment could not be completed");
    expect(document.title).toBe("Payment could not be completed | WE LEAD");
  });
});
