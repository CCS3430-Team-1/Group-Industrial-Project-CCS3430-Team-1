import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it("is neutral unless a tone is given", () => {
    render(<StatusBadge>Pending</StatusBadge>);
    expect(screen.getByText("Pending")).toHaveClass("wl-badge", "wl-badge--neutral");
  });

  it.each(["success", "warning", "danger", "info"] as const)("shows the %s tone", (tone) => {
    render(<StatusBadge tone={tone}>Status</StatusBadge>);
    expect(screen.getByText("Status")).toHaveClass(`wl-badge--${tone}`);
    expect(screen.getByText("Status")).not.toHaveClass("wl-badge--neutral");
  });

  it("passes on its own class and attributes", () => {
    render(<StatusBadge className="extra" title="Paid today">Paid</StatusBadge>);
    expect(screen.getByTitle("Paid today")).toHaveClass("wl-badge", "extra");
  });
});
