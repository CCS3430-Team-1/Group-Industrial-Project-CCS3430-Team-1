import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, Container, FooterBar, HeaderBar, PageLayout, Stack } from "./Layout";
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

  it("renders a public page without the parts that are not given", () => {
    const { container } = render(<PageLayout>Content</PageLayout>);
    expect(container.firstChild).toHaveClass("wl-page--public");
    expect(screen.getByRole("link", { name: "Skip to main content" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "wl-main-content");
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("puts the menu of HeaderBar in a navigation and its actions beside it", () => {
    render(<HeaderBar nav={<a href="/reports">Reports</a>} actions={<button>Sign out</button>} tone="surface" />);
    const nav = screen.getByRole("navigation");
    expect(nav).toContainElement(screen.getByRole("link", { name: "Reports" }));
    expect(nav).not.toContainElement(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getByRole("banner")).toHaveClass("wl-header--surface");
  });

  it("gives a Card a heading only when it has a title", () => {
    const { rerender } = render(<Card title="Totals" actions={<button>Export</button>}>Body</Card>);
    expect(screen.getByRole("heading", { level: 2, name: "Totals" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();

    rerender(<Card>Body</Card>);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByText("Body")).toBeInTheDocument();
  });

  it("turns the Stack and Container options into classes", () => {
    render(
      <Container size="sm">
        <Stack direction="horizontal" gap="xs" align="center" justify="between" wrap>Items</Stack>
      </Container>,
    );
    const stack = screen.getByText("Items");
    expect(stack).toHaveClass(
      "wl-stack--horizontal",
      "wl-stack--gap-xs",
      "wl-stack--align-center",
      "wl-stack--justify-between",
      "wl-stack--wrap",
    );
    expect(stack.parentElement).toHaveClass("wl-container--sm");
  });
});
