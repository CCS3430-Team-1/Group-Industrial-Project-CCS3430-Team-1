import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { goToCheckout } from "../donation/navigation";
import { json, mockApi, pageContent } from "../test/api";
import { DonationPage } from "./DonationPage";

vi.mock("../donation/navigation", () => ({ goToCheckout: vi.fn(() => true) }));

const checkout = { ref: "d_8fK2xQ9mLp3T", status: "PENDING", checkoutUrl: "https://demo.vivapayments.com/web/checkout?ref=1234567890123456" };

function renderPage() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <DonationPage />
    </MemoryRouter>,
  );
  return user;
}

const submit = () => screen.getByRole("button", { name: /^Donate/ });
const donationCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === "/api/v1/donations");

async function fillDonor(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Full name/), "  Maria Papadopoulou ");
  await user.type(screen.getByLabelText(/Email address/), "maria@example.com");
}

beforeEach(() => {
  vi.mocked(goToCheckout).mockClear();
});

describe("content", () => {
  it("shows the why-donate text and impact numbers from the content endpoint", async () => {
    renderPage();
    expect(await screen.findByText("Thank you for being part of our mission.")).toBeInTheDocument();
    expect(screen.getByText(/inspire, educate, and support women/)).toBeInTheDocument();
    expect(screen.getByText("3 in 4")).toBeInTheDocument();
    expect(screen.getByText("people in our online community")).toBeInTheDocument();
  });

  it("asks for the content in the page language", async () => {
    const fetchMock = mockApi();
    renderPage();
    await screen.findByText("3 in 4");
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/content?locale=en", expect.anything());
  });

  it("offers a retry when the content cannot be loaded, and the form still works", async () => {
    let fail = true;
    mockApi({ content: () => (fail ? json({ error: { code: "INTERNAL", message: "x" } }, 500) : json(pageContent)) });
    const user = renderPage();
    expect(await screen.findByText("We couldn’t load this part of the page.")).toBeInTheDocument();
    expect(submit()).toBeEnabled();

    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("3 in 4")).toBeInTheDocument();
  });

  it("shows the IBAN and account holder behind the bank transfer toggle, with copy", async () => {
    const user = renderPage();
    await screen.findByText("3 in 4");
    const toggle = screen.getByRole("button", { name: "Prefer a bank transfer? (IBAN)" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/GR08/)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const bank = screen.getByRole("region", { name: "Donate by bank transfer" });
    expect(within(bank).getByText("GR08 0140 6610 6610 0200 2033 847")).toBeInTheDocument();
    expect(within(bank).getByText("WE LEAD NON PROFIT CIVIL COMPANY")).toBeInTheDocument();
    expect(within(bank).getByText(/hello@joinwelead\.org/)).toBeInTheDocument();

    await user.click(within(bank).getByRole("button", { name: "Copy IBAN" }));
    expect(await within(bank).findByText("IBAN copied")).toBeInTheDocument();
    await expect(navigator.clipboard.readText()).resolves.toBe(pageContent.iban);
  });
});

describe("form defaults and choices", () => {
  it("links to the privacy notice in a new tab, so nothing typed is lost", () => {
    renderPage();
    const link = screen.getByRole("link", { name: "Privacy notice (opens in a new tab)" });
    expect(link).toHaveAttribute("href", "/privacy");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("starts one-off at €20 with the newsletter box unticked", () => {
    renderPage();
    expect(screen.getByRole("radio", { name: "One-off" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "€20" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Keep me updated about WE LEAD’s news and programs." })).not.toBeChecked();
    expect(submit()).toHaveTextContent("Donate €20");
  });

  it("switches between presets and another amount", async () => {
    const user = renderPage();
    await user.click(screen.getByRole("radio", { name: "€50" }));
    expect(submit()).toHaveTextContent("Donate €50");

    const other = screen.getByLabelText("Other amount");
    await user.type(other, "12,50");
    expect(screen.getByRole("radio", { name: "€50" })).not.toBeChecked();
    expect(submit()).toHaveTextContent("Donate €12.50");

    await user.click(screen.getByRole("radio", { name: "€5" }));
    expect(other).toHaveValue("");
    expect(submit()).toHaveTextContent("Donate €5");
  });

  it("keeps the chosen amount when the donor only passes through the other amount", async () => {
    const user = renderPage();
    await user.click(screen.getByRole("radio", { name: "€50" }));
    await user.tab();
    expect(screen.getByLabelText("Other amount")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("radio", { name: "€50" })).toBeChecked();
    expect(submit()).toHaveTextContent("Donate €50");
  });

  it("switches to monthly and explains how to cancel", async () => {
    const user = renderPage();
    await user.click(screen.getByRole("radio", { name: "Monthly" }));
    expect(submit()).toHaveTextContent("Donate €20 a month");
    expect(screen.getByText(/cancel anytime with the link in your confirmation email/)).toBeInTheDocument();
  });
});

describe("validation", () => {
  it("lists missing fields on submit without calling the API", async () => {
    const fetchMock = mockApi();
    const user = renderPage();
    await user.click(submit());

    const summary = screen.getByText("Please check the following:").closest("[role=alert]") as HTMLElement;
    expect(summary).toHaveFocus();
    expect(within(summary).getByRole("link", { name: "Full name: Enter your full name." })).toHaveAttribute("href", "#donor-name");
    expect(within(summary).getByRole("link", { name: /Email address: Enter your email address/ })).toBeInTheDocument();
    expect(donationCalls(fetchMock)).toHaveLength(0);
  });

  it("checks a field when the donor leaves it and clears the error on typing", async () => {
    const user = renderPage();
    const email = screen.getByLabelText(/Email address/);
    await user.type(email, "maria@");
    await user.tab();
    expect(screen.getByText("Enter an email address like name@example.com.")).toBeInTheDocument();
    expect(email).toHaveAttribute("aria-invalid", "true");

    await user.type(email, "example.com");
    expect(screen.queryByText("Enter an email address like name@example.com.")).not.toBeInTheDocument();
  });

  it.each([
    ["3", "The smallest donation is €5."],
    ["10001", /The largest online donation is €10,000/],
    ["abc", "Enter an amount in euros, like 25 or 25.50."],
  ])("rejects another amount of %s", async (value, error) => {
    const user = renderPage();
    await user.type(screen.getByLabelText("Other amount"), value);
    await user.tab();
    expect(screen.getByText(error)).toBeInTheDocument();
  });
});

describe("submitting", () => {
  it("creates the donation and goes to the hosted checkout", async () => {
    const fetchMock = mockApi({ donations: () => json(checkout, 201) });
    const user = renderPage();
    await user.click(screen.getByRole("radio", { name: "Monthly" }));
    await user.click(screen.getByRole("radio", { name: "€50" }));
    await fillDonor(user);
    await user.click(screen.getByRole("checkbox"));
    await user.click(submit());

    await waitFor(() => expect(goToCheckout).toHaveBeenCalledWith(checkout.checkoutUrl));
    const [, init] = donationCalls(fetchMock)[0]!;
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      amountCents: 5000,
      type: "MONTHLY",
      fullName: "Maria Papadopoulou",
      email: "maria@example.com",
      newsletterOptIn: true,
      locale: "en",
    });
    expect(screen.getByRole("button", { name: /Taking you to secure checkout/ })).toBeDisabled();
  });

  it("sends another amount in cents and the newsletter box unticked", async () => {
    const fetchMock = mockApi({ donations: () => json(checkout, 201) });
    const user = renderPage();
    await user.type(screen.getByLabelText("Other amount"), "19.99");
    await fillDonor(user);
    await user.click(submit());

    await waitFor(() => expect(donationCalls(fetchMock)).toHaveLength(1));
    const body = JSON.parse(String(donationCalls(fetchMock)[0]![1]?.body));
    expect(body).toMatchObject({ amountCents: 1999, type: "ONE_OFF", newsletterOptIn: false });
  });

  it("explains a payment provider outage and lets the donor try again", async () => {
    mockApi({
      donations: () => json({ error: { code: "PROVIDER_ERROR", message: "The payment service is not available." } }, 502),
    });
    const user = renderPage();
    await fillDonor(user);
    await user.click(submit());

    expect(await screen.findByText(/Our payment provider isn’t responding right now/)).toBeInTheDocument();
    expect(submit()).toBeEnabled();
    expect(goToCheckout).not.toHaveBeenCalled();
  });

  it("tells the donor to wait when too many donations were started from their connection", async () => {
    mockApi({ donations: () => json({ error: { code: "RATE_LIMITED", message: "Too many attempts." } }, 429) });
    const user = renderPage();
    await fillDonor(user);
    await user.click(submit());

    expect(await screen.findByText(/Please try again in 15 minutes, or donate by bank transfer/)).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it("shows the API's field errors on the right fields", async () => {
    mockApi({
      donations: () =>
        json({ error: { code: "VALIDATION_ERROR", message: "Invalid", details: [{ field: "email", message: "Must be a valid e-mail address." }] } }, 400),
    });
    const user = renderPage();
    await fillDonor(user);
    await user.click(submit());

    expect(await screen.findByText("Enter an email address like name@example.com.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/)).toHaveAttribute("aria-invalid", "true");
  });

  it("says so when the server cannot be reached", async () => {
    mockApi({
      donations: () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const user = renderPage();
    await fillDonor(user);
    await user.click(submit());
    expect(await screen.findByText(/We couldn’t connect/)).toBeInTheDocument();
  });
});
