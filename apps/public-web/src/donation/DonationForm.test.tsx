import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "../api/client";
import { json, mockApi, pageContent } from "../test/api";
import { DonationForm, type DonationPrefill } from "./DonationForm";
import { goToCheckout } from "./navigation";

vi.mock("./navigation", () => ({ goToCheckout: vi.fn(() => true) }));

const checkout = { ref: "d_8fK2xQ9mLp3T", status: "PENDING", checkoutUrl: "https://demo.vivapayments.com/web/checkout?ref=1" };
const created = () => json(checkout, 201);

function renderForm({ prefill, locale = "en" }: { prefill?: DonationPrefill; locale?: Locale } = {}) {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <DonationForm locale={locale} content={{ status: "ready", content: pageContent }} onRetryContent={vi.fn()} prefill={prefill} />
    </MemoryRouter>,
  );
  return user;
}

const submit = () => screen.getByRole("button", { name: /^Donate/ });
const donationCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === "/api/v1/donations");

async function fillDonor(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Full name/), "Maria Papadopoulou");
  await user.type(screen.getByLabelText(/Email address/), "maria@example.com");
}

beforeEach(() => {
  vi.mocked(goToCheckout).mockReset().mockReturnValue(true);
});

describe("starting amount", () => {
  it("selects the button when the donor comes back with a preset amount", () => {
    renderForm({ prefill: { amountCents: 5000, type: "MONTHLY" } });
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "€50" })).toBeChecked();
    expect(screen.getByLabelText("Other amount")).toHaveValue("");
    expect(submit()).toHaveTextContent("Donate €50 a month");
  });

  it.each([
    [1250, "12.50", "Donate €12.50"],
    [3000, "30", "Donate €30"],
  ])("puts %i cents in the other amount", (amountCents, value, label) => {
    renderForm({ prefill: { amountCents, type: "ONE_OFF" } });
    expect(screen.getByLabelText("Other amount")).toHaveValue(value);
    expect(screen.getByRole("radio", { name: "€20" })).not.toBeChecked();
    expect(submit()).toHaveTextContent(label);
  });

  it.each([100, 2_000_000])("starts at €20 when %i cents is not allowed", (amountCents) => {
    renderForm({ prefill: { amountCents, type: "ONE_OFF" } });
    expect(screen.getByRole("radio", { name: "€20" })).toBeChecked();
  });
});

describe("error summary", () => {
  it("links every error to its field and drops one as soon as it is being fixed", async () => {
    const user = renderForm();
    const other = screen.getByLabelText("Other amount");
    await user.type(other, "3");
    await user.clear(other);
    await user.click(submit());

    const summary = screen.getByText("Please check the following:").closest("[role=alert]") as HTMLElement;
    const targets = within(summary).getAllByRole("link").map((link) => link.getAttribute("href")?.slice(1));
    expect(targets).toEqual([other.id, screen.getByLabelText(/Full name/).id, screen.getByLabelText(/Email address/).id]);

    await user.click(screen.getByRole("radio", { name: "€5" }));
    expect(within(summary).getAllByRole("link")).toHaveLength(2);
    await fillDonor(user);
    expect(screen.queryByText("Please check the following:")).not.toBeInTheDocument();
  });
});

describe("sending", () => {
  it("creates one donation when the form is sent twice", async () => {
    const fetchMock = mockApi({ donations: created });
    const user = renderForm();
    await fillDonor(user);
    const form = submit().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(goToCheckout).toHaveBeenCalledTimes(1));
    expect(donationCalls(fetchMock)).toHaveLength(1);
  });

  it("sends the language of the page and shows amounts in it", async () => {
    const fetchMock = mockApi({ donations: created });
    const user = renderForm({ locale: "el" });
    expect(screen.getByRole("radio", { name: /^20\s€$/ })).toBeChecked();
    await fillDonor(user);
    await user.click(submit());

    await waitFor(() => expect(donationCalls(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(donationCalls(fetchMock)[0]![1]?.body))).toMatchObject({ locale: "el", amountCents: 2000 });
  });

  it("can be used again when the browser brings the donor back from the checkout", async () => {
    mockApi({ donations: created });
    const user = renderForm();
    await fillDonor(user);
    await user.click(submit());
    expect(await screen.findByRole("button", { name: /Taking you to secure checkout/ })).toBeDisabled();

    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(submit()).toBeEnabled();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Maria Papadopoulou");
  });
});

describe("when something goes wrong", () => {
  const generic = /Something went wrong on our side/;

  it("does not leave the donor waiting when the checkout address is refused", async () => {
    vi.mocked(goToCheckout).mockReturnValue(false);
    mockApi({ donations: created });
    const user = renderForm();
    await fillDonor(user);
    await user.click(submit());

    expect(await screen.findByText(generic)).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it.each([
    ["a server error", { code: "INTERNAL", message: "x" }, 500],
    ["an error in a field the form does not have", { code: "VALIDATION_ERROR", message: "x", details: [{ field: "locale", message: "x" }] }, 400],
  ])("explains %s, moves the focus there and keeps what was typed", async (_, error, status) => {
    mockApi({ donations: () => json({ error }, status) });
    const user = renderForm();
    await fillDonor(user);
    await user.click(submit());

    const message = await screen.findByText(generic);
    expect(message.closest("[role=alert]")).toHaveFocus();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Maria Papadopoulou");
    expect(screen.getByLabelText(/Email address/)).toHaveValue("maria@example.com");

    await user.type(screen.getByLabelText(/Full name/), "s");
    expect(screen.queryByText(generic)).not.toBeInTheDocument();
  });
});
