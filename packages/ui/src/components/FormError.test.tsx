import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FieldError, FormErrorSummary } from "./FormError";

describe("Form error display", () => {
  it("renders nothing when empty", () => {
    const { container } = render(
      <>
        <FieldError />
        <FormErrorSummary />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders form summary with title, message, linked field errors, and dismiss", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <FormErrorSummary
        title="Please check your submission"
        message="Some fields need your attention."
        errors={[
          { field: "Email", message: "Invalid email format", fieldId: "email-input" },
          "Amount must be at least €5",
        ]}
        onDismiss={onDismiss}
        dismissLabel="Close errors"
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Please check your submission");
    expect(alert).toHaveTextContent("Some fields need your attention.");
    expect(alert).toHaveTextContent("Amount must be at least €5");

    const link = screen.getByRole("link", { name: "Email: Invalid email format" });
    expect(link).toHaveAttribute("href", "#email-input");

    await user.click(screen.getByRole("button", { name: "Close errors" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
