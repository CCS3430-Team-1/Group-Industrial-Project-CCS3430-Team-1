import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { PrivacyPage } from "./PrivacyPage";

const renderPage = () => render(<PrivacyPage />, { wrapper: MemoryRouter });

describe("PrivacyPage", () => {
  it("covers what is stored, who sees it, for how long, and the donor's rights", () => {
    renderPage();
    const sections = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(sections).toEqual([
      "Who is responsible",
      "What we store and why",
      "Who sees it",
      "How long we keep it",
      "What you can ask for",
    ]);
  });

  // The rules in docs/privacy.md. If one changes, the page has to change too.
  it.each([
    ["If you didn’t complete a payment", /^90 days after your last attempt/],
    ["If you donated", /^5 years after the end of the year of your last payment/],
    ["If you get the newsletter", /until you unsubscribe/],
  ])("%s: says how long the data is kept", (label, text) => {
    renderPage();
    expect(screen.getByText(label).nextElementSibling).toHaveTextContent(text);
  });

  it("links to WE LEAD and to the data protection authority", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "hello@joinwelead.org" })).toHaveAttribute(
      "href",
      "mailto:hello@joinwelead.org",
    );
    expect(screen.getByRole("link", { name: "Hellenic Data Protection Authority" })).toHaveAttribute(
      "href",
      "https://www.dpa.gr",
    );
  });

  it("has its own page title, and gives the old one back", () => {
    const { unmount } = renderPage();
    expect(document.title).toBe("Privacy notice | WE LEAD");
    unmount();
    expect(document.title).toBe("Donate | WE LEAD");
  });
});
