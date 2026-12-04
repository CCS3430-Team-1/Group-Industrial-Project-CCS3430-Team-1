import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, FooterBar, HeaderBar, PageLayout, Stack } from "./Layout";
import { StatusBadge } from "./StatusBadge";

describe("Layout and StatusBadge", () => {
  it("renders PageLayout with skip link, header, sidebar, main content, and footer", () => {
    render(
      <PageLayout
        variant="admin"
        skipToContentLabel="Skip to content"
        header={<HeaderBar brand="WE LEAD Admin" nav={<a href="/donations">Donations</a>} />}
        sidebar={<nav aria-label="Sidebar">Sidebar links</nav>}
        footer={<FooterBar left="WE LEAD" right="2026" />}
      >
        <Stack gap="lg">
          <Card title="Summary" subtitle="Monthly totals" footer="Updated now">
            <StatusBadge tone="success">PAID</StatusBadge>
          </Card>
        </Stack>
      </PageLayout>,
    );

    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute(
      "href",
      "#wl-main-content",
    );
    expect(screen.getByRole("banner")).toHaveTextContent("WE LEAD Admin");
    expect(screen.getByRole("complementary")).toHaveTextContent("Sidebar links");
    expect(screen.getByRole("main")).toHaveTextContent("Summary");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("WE LEAD");
    expect(screen.getByText("PAID")).toHaveClass("wl-badge--success");
  });
});
