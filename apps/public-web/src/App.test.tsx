import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("Public app using @welead/ui", () => {
  it("renders shared layout, buttons, inputs, table, and validates form errors", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { name: "Support WE LEAD" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Keep me updated about WE LEAD's news and programs."),
    ).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Continue to checkout" }));
    expect(screen.getByText("Please review the form before continuing")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "€50" }));
    await user.type(screen.getByLabelText(/Full name/i), "Eleni Papadopoulou");
    await user.type(screen.getByLabelText(/Email address/i), "eleni@example.com");
    await user.click(screen.getByRole("button", { name: "Continue to checkout" }));

    expect(screen.getByText("Ready for one-off €50 donation")).toBeInTheDocument();
  });
});
