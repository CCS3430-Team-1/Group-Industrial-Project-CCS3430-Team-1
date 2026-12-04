import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Checkbox, Input, Select, TextArea } from "./Input";

describe("Input controls", () => {
  it("associates label, hint, and error via aria-describedby and aria-invalid", () => {
    render(
      <Input
        id="donor-email"
        label="Email address"
        required
        hint="Used only for your donation confirmation."
        error="Enter a valid email address."
      />,
    );

    const input = screen.getByLabelText(/Email address/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "donor-email-hint donor-email-error");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address.");
  });

  it("supports prefix and suffix affixes", () => {
    render(<Input label="Amount" prefix="€" suffix="EUR" defaultValue="20" />);
    expect(screen.getByText("€")).toBeInTheDocument();
    expect(screen.getByText("EUR")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toHaveValue("20");
  });

  it("renders TextArea, Select, and Checkbox with interactive values", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <TextArea label="Why donate" defaultValue="Empowering women in tech" />
        <Select
          label="Status"
          placeholder="All statuses"
          options={[
            { value: "PAID", label: "Paid" },
            { value: "FAILED", label: "Failed" },
          ]}
        />
        <Checkbox label="Keep me updated about WE LEAD's news and programs." />
      </div>,
    );

    expect(screen.getByLabelText("Why donate")).toHaveValue("Empowering women in tech");

    const select = screen.getByLabelText("Status");
    await user.selectOptions(select, "PAID");
    expect(select).toHaveValue("PAID");

    const checkbox = screen.getByLabelText("Keep me updated about WE LEAD's news and programs.");
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
  });
});
