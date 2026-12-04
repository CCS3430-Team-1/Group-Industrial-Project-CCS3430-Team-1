import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, ButtonGroup } from "./Button";

describe("Button", () => {
  it("renders with default type=button and primary variant", () => {
    render(<Button>Donate now</Button>);
    const btn = screen.getByRole("button", { name: "Donate now" });
    expect(btn).toHaveAttribute("type", "button");
    expect(btn).toHaveClass("wl-btn", "wl-btn--primary", "wl-btn--md");
  });

  it("calls onClick when clicked and respects disabled/loading states", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    const { rerender } = render(
      <Button variant="secondary" onClick={onClick}>
        Continue
      </Button>,
    );

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="secondary" loading onClick={onClick}>
        Continue
      </Button>,
    );

    const loadingBtn = screen.getByRole("button", { name: "Continue" });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute("aria-busy", "true");
    await user.click(loadingBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders ButtonGroup with attached styling when requested", () => {
    render(
      <ButtonGroup attached aria-label="Preset amounts">
        <Button variant="outline">€5</Button>
        <Button variant="outline">€20</Button>
      </ButtonGroup>,
    );

    expect(screen.getByRole("group", { name: "Preset amounts" })).toHaveClass(
      "wl-btn-group--attached",
    );
  });
});
