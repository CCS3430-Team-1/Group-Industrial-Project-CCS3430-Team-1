import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { pageContent } from "../test/api";
import { BankTransfer, formatIban } from "./BankTransfer";

const ready = { status: "ready", content: pageContent } as const;

describe("formatIban", () => {
  it("groups the IBAN in fours, however it was typed", () => {
    expect(formatIban("GR0801406610661002002033847")).toBe("GR08 0140 6610 6610 0200 2033 847");
    expect(formatIban("GR08 01406610 6610")).toBe("GR08 0140 6610 6610");
  });
});

describe("BankTransfer", () => {
  it("waits for the bank details", () => {
    render(<BankTransfer id="bank" state={{ status: "loading" }} onRetry={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Donate by bank transfer" })).toHaveTextContent("Loading");
    expect(screen.queryByRole("button", { name: "Copy IBAN" })).not.toBeInTheDocument();
  });

  it("offers a retry when the bank details cannot be loaded", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<BankTransfer id="bank" state={{ status: "error" }} onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("does not say that the IBAN was copied when the browser refuses", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(<BankTransfer id="bank" state={ready} onRetry={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Copy IBAN" }));
    expect(writeText).toHaveBeenCalledWith(pageContent.iban);
    expect(screen.queryByText("IBAN copied")).not.toBeInTheDocument();
  });

  it("uses the heading level that fits the page", () => {
    const { rerender } = render(<BankTransfer id="bank" state={ready} onRetry={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 3, name: "Donate by bank transfer" })).toBeInTheDocument();
    rerender(<BankTransfer id="bank" state={ready} onRetry={vi.fn()} titleAs="h2" />);
    expect(screen.getByRole("heading", { level: 2, name: "Donate by bank transfer" })).toBeInTheDocument();
  });
});
