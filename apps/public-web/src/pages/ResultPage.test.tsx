import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "../App";
import { paths } from "../routes";
import { donationStatus, json, mockApi } from "../test/api";

const REF = "d_8fK2xQ9mLp3T";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("result pages", () => {
  it("loads the donation after a reload of the thank-you page", async () => {
    mockApi({ status: () => json(donationStatus({ status: "PAID", type: "MONTHLY", amountCents: 5000 })) });
    renderAt(`${paths.thankYou}?ref=${REF}`);
    expect(await screen.findByText("Monthly donation of €50")).toBeInTheDocument();
    expect(screen.getByText(/same day each month/)).toBeInTheDocument();
  });

  it("reads fine without a donation reference", () => {
    const fetchMock = mockApi();
    renderAt(paths.thankYou);
    expect(screen.getByText("A confirmation with your donation certificate is on its way to your email address.")).toBeInTheDocument();
    expect(screen.queryByText(/donation of/)).not.toBeInTheDocument();
    expect(screen.queryByText(/same day each month/)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/status"))).toBe(false);
  });

  it("moves to the page that matches the donation's status", async () => {
    mockApi({ status: () => json(donationStatus({ status: "FAILED" })) });
    const router = renderAt(`${paths.thankYou}?ref=${REF}`);
    expect(await heading("Payment could not be completed")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.failed);
    expect(router.state.location.search).toBe(`?ref=${REF}`);
  });

  it.each([
    [paths.failed, "Payment could not be completed"],
    [paths.cancelled, "Donation cancelled"],
  ])("%s offers the bank transfer alternative", async (path, title) => {
    renderAt(path);
    expect(await heading(title)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Donate by bank transfer" })).toBeInTheDocument();
    expect(await screen.findByText("GR08 0140 6610 6610 0200 2033 847")).toBeInTheDocument();
    expect(screen.getByText("WE LEAD NON PROFIT CIVIL COMPANY")).toBeInTheDocument();
  });

  it("does not offer the bank transfer on the thank-you page", () => {
    renderAt(paths.thankYou);
    expect(screen.queryByText("Donate by bank transfer")).not.toBeInTheDocument();
  });

  it("points a failed payment to help", () => {
    renderAt(paths.failed);
    expect(screen.getByText(/write to us at hello@joinwelead.org/)).toBeInTheDocument();
  });
});

describe("trying again", () => {
  it("brings the donor back to the form with the same amount and frequency", async () => {
    mockApi({ status: () => json(donationStatus({ status: "FAILED", type: "MONTHLY", amountCents: 5000 })) });
    const user = userEvent.setup();
    const router = renderAt(`${paths.failed}?ref=${REF}`);
    await screen.findByText("Monthly donation of €50");

    await user.click(screen.getByRole("link", { name: "Try payment again" }));
    expect(router.state.location.pathname).toBe(paths.donation);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "€50" })).toBeChecked();
  });

  it("puts an amount that is not a preset in the other-amount field", async () => {
    mockApi({ status: () => json(donationStatus({ status: "CANCELLED", amountCents: 1250 })) });
    const user = userEvent.setup();
    renderAt(`${paths.cancelled}?ref=${REF}`);
    await screen.findByText("One-off donation of €12.50");

    await user.click(screen.getByRole("link", { name: "Return to donation form" }));
    expect(screen.getByRole("radio", { name: "One-off" })).toBeChecked();
    expect(screen.getByLabelText("Other amount")).toHaveValue("12.50");
    expect(screen.getByRole("radio", { name: "€20" })).not.toBeChecked();
  });

  it("starts from the defaults without a donation", async () => {
    const user = userEvent.setup();
    renderAt(paths.failed);
    await user.click(screen.getByRole("link", { name: "Try payment again" }));
    expect(screen.getByRole("radio", { name: "One-off" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "€20" })).toBeChecked();
  });
});
