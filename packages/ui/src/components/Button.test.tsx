import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormEvent } from "react";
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

  it("does nothing when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Donate</Button>);
    const btn = screen.getByRole("button", { name: "Donate" });
    expect(btn).toBeDisabled();
    expect(btn).not.toHaveAttribute("aria-busy");
    await user.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps icons out of the name and hides them while loading", () => {
    const { rerender } = render(<Button leftIcon="←" rightIcon="→">Next</Button>);
    expect(screen.getByRole("button", { name: "Next" })).toHaveTextContent("←Next→");

    rerender(<Button leftIcon="←" rightIcon="→" loading>Next</Button>);
    expect(screen.getByRole("button", { name: "Next" }).textContent).toBe("Next");
  });

  it("submits a form when its type is submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Plain</Button>
        <Button type="submit" size="lg" fullWidth>Send</Button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Plain" }));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Send" })).toHaveClass("wl-btn--lg", "wl-btn--full");
  });
});
