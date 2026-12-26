import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routes } from "../App";
import { MAX_POLLS, POLL_INTERVAL_MS, REPORT_RETRIES, REPORT_RETRY_MS } from "../donation/paymentReturn";
import { paths } from "../routes";
import { donationStatus, json, mockApi } from "../test/api";

const ORDER = "1234567890123456";
const REF = "d_8fK2xQ9mLp3T";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const heading = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const returnCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === "/api/v1/payments/return");
const statusCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === `/api/v1/donations/${REF}/status`);

afterEach(() => {
  vi.useRealTimers();
});

describe("reporting the return", () => {
  it("reports a success return and shows the thank-you page with the donation", async () => {
    const fetchMock = mockApi({ paymentReturn: () => json(donationStatus({ status: "PAID" })) });
    const router = renderAt(`${paths.vivaSuccess}?t=tx-1&s=${ORDER}&lang=en-GB`);

    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.thankYou);
    expect(router.state.location.search).toBe(`?ref=${REF}`);
    expect(screen.getByText("One-off donation of €20")).toBeInTheDocument();
    expect(screen.getByText("A confirmation with your donation certificate is on its way to your email address.")).toBeInTheDocument();

    const [, init] = returnCalls(fetchMock)[0]!;
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ orderCode: ORDER, result: "success" });
    // The return page handed the donation over: no second request for it.
    expect(statusCalls(fetchMock)).toHaveLength(0);
  });

  it("reports a failure return and shows the cancelled page", async () => {
    const fetchMock = mockApi({ paymentReturn: () => json(donationStatus({ status: "CANCELLED" })) });
    const router = renderAt(`${paths.vivaFailure}?s=${ORDER}`);

    expect(await heading("Donation cancelled")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.cancelled);
    expect(JSON.parse(String(returnCalls(fetchMock)[0]![1]?.body))).toEqual({ orderCode: ORDER, result: "failure" });
  });

  it("shows the failed page when the provider already reported a failed payment", async () => {
    mockApi({ paymentReturn: () => json(donationStatus({ status: "FAILED" })) });
    const router = renderAt(`${paths.vivaFailure}?s=${ORDER}`);
    expect(await heading("Payment could not be completed")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.failed);
  });

  it("treats the stub provider's return URL as a success return", async () => {
    const fetchMock = mockApi({ paymentReturn: () => json(donationStatus({ status: "PAID" })) });
    renderAt(`${paths.stubReturn}?ref=${REF}&s=${ORDER}`);
    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
    expect(JSON.parse(String(returnCalls(fetchMock)[0]![1]?.body))).toEqual({ orderCode: ORDER, result: "success" });
  });

  it("says the donation is unknown without asking the API when the URL has no order code", async () => {
    const fetchMock = mockApi();
    renderAt(`${paths.vivaSuccess}?s=not-a-code`);
    expect(await heading("We couldn’t find this donation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to donation form" })).toHaveAttribute("href", paths.donation);
    expect(returnCalls(fetchMock)).toHaveLength(0);
  });

  it("says the donation is unknown when the API does not know the order code", async () => {
    mockApi({ paymentReturn: () => json({ error: { code: "NOT_FOUND", message: "Donation not found." } }, 404) });
    renderAt(`${paths.vivaSuccess}?s=${ORDER}`);
    expect(await heading("We couldn’t find this donation")).toBeInTheDocument();
  });

  it("quietly retries a single server error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    const fetchMock = mockApi({
      paymentReturn: () => {
        calls += 1;
        if (calls === 1) return json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } }, 500);
        return json(donationStatus({ status: "PAID" }));
      },
    });
    renderAt(`${paths.vivaSuccess}?s=${ORDER}`);
    await act(() => vi.advanceTimersByTimeAsync(REPORT_RETRY_MS));
    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
    expect(returnCalls(fetchMock)).toHaveLength(2);
    expect(screen.queryByText("We couldn’t check your donation")).not.toBeInTheDocument();
  });

  it("offers a retry when the API stays unreachable", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let online = false;
    const fetchMock = mockApi({
      paymentReturn: () => {
        if (!online) throw new TypeError("Failed to fetch");
        return json(donationStatus({ status: "CANCELLED" }));
      },
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt(`${paths.vivaFailure}?s=${ORDER}`);

    await act(() => vi.advanceTimersByTimeAsync(REPORT_RETRY_MS * REPORT_RETRIES));
    expect(await heading("We couldn’t check your donation")).toBeInTheDocument();
    expect(returnCalls(fetchMock)).toHaveLength(1 + REPORT_RETRIES);
    online = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await heading("Donation cancelled")).toBeInTheDocument();
  });
});

describe("waiting for the payment to be confirmed", () => {
  it("checks the status until the payment is confirmed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let checks = 0;
    const fetchMock = mockApi({
      paymentReturn: () => json(donationStatus()),
      status: () => {
        checks += 1;
        return json(donationStatus({ status: checks < 3 ? "PENDING" : "PAID", type: "MONTHLY", amountCents: 1250 }));
      },
    });
    renderAt(`${paths.vivaSuccess}?s=${ORDER}`);
    expect(await heading("Confirming your donation…")).toBeInTheDocument();

    for (let i = 0; i < 3; i += 1) {
      await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    }
    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
    expect(statusCalls(fetchMock)).toHaveLength(3);
    expect(screen.getByText("Monthly donation of €12.50")).toBeInTheDocument();
    expect(screen.getByText(/Your confirmation email has a link to cancel anytime/)).toBeInTheDocument();
  });

  it("keeps checking through a dropped connection", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let checks = 0;
    mockApi({
      paymentReturn: () => json(donationStatus()),
      status: () => {
        checks += 1;
        if (checks === 1) throw new TypeError("Failed to fetch");
        return json(donationStatus({ status: "PAID" }));
      },
    });
    renderAt(`${paths.vivaSuccess}?s=${ORDER}`);
    await heading("Confirming your donation…");
    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2));
    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
  });

  it("stops waiting after a while and lets the donor check again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let paid = false;
    const fetchMock = mockApi({
      paymentReturn: () => json(donationStatus({ status: paid ? "PAID" : "PENDING" })),
      status: () => json(donationStatus()),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt(`${paths.vivaSuccess}?s=${ORDER}`);
    await heading("Confirming your donation…");

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * MAX_POLLS));
    expect(await heading("Still confirming your donation")).toBeInTheDocument();
    expect(statusCalls(fetchMock)).toHaveLength(MAX_POLLS);

    paid = true;
    await user.click(screen.getByRole("button", { name: "Check again" }));
    expect(await heading("Thank you for supporting WE LEAD!")).toBeInTheDocument();
    expect(returnCalls(fetchMock).length).toBeGreaterThanOrEqual(2);
  });
});
