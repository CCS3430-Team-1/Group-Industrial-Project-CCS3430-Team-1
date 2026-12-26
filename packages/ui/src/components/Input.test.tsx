import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ComponentType } from "react";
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

  const fields = [
    ["Input", Input],
    ["TextArea", TextArea],
    ["Select", Select],
    ["Checkbox", Checkbox],
  ] as [string, ComponentType<{ label: string; hint?: string; error?: string; disabled?: boolean }>][];

  it.each(fields)("%s reads out its hint and error with the field", (_, Field) => {
    render(<Field label="Field" hint="A hint" error="An error" />);
    const field = screen.getByLabelText("Field");
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription("A hint An error");
  });

  it.each(fields)("%s has no error state or description by itself", (_, Field) => {
    render(<Field label="Field" />);
    const field = screen.getByLabelText("Field");
    expect(field).toBeValid();
    expect(field).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each(fields)("%s can be disabled", (_, Field) => {
    render(<Field label="Field" disabled />);
    expect(screen.getByLabelText("Field")).toBeDisabled();
  });

  it("gives two fields without an id different ids", () => {
    render(
      <>
        <Input label="First" />
        <Input label="Second" />
      </>,
    );
    expect(screen.getByLabelText("First").id).not.toBe(screen.getByLabelText("Second").id);
  });

  it("marks a required field and keeps the star out of its name", () => {
    render(<Input label="Full name" required />);
    expect(screen.getByRole("textbox", { name: "Full name" })).toBeRequired();
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
  });

  it("gives the input to a ref, so a form can focus it", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input ref={ref} label="Email" />);
    ref.current?.focus();
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("does not let a required Select go back to its placeholder", () => {
    render(
      <Select label="Role" required placeholder="Choose a role" defaultValue="">
        <option value="MANAGER">Manager</option>
      </Select>,
    );
    expect(screen.getByRole("option", { name: "Choose a role" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Manager" })).toBeEnabled();
  });
});
