import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("Admin app using @welead/ui", () => {
  it("renders donations table with filters and validates login form errors", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { name: "Donations" })).toBeInTheDocument();
    expect(screen.getByText("Maria K.")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Status"), "FAILED");
    expect(screen.queryByText("Maria K.")).not.toBeInTheDocument();
    expect(screen.getByText("Anna D.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Login form" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Unable to sign in")).toBeInTheDocument();
  });
});
