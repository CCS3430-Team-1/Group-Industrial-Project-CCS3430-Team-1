import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "../App";
import { paths } from "../routes";
import { json, mockApi } from "../test/api";

const TOKEN = "Zk3v-9sQ_a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwX";

function renderAt(search: string) {
  const router = createMemoryRouter(routes, { initialEntries: [`${paths.cancelMonthly}${search}`] });
  render(<RouterProvider router={router} />);
}

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const stopButton = () => screen.getByRole("button", { name: "Stop monthly donation" });
const cancelCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === "/api/v1/subscriptions/cancel");
const stoppedAt = (cancelledAt: string) => () => json({ status: "CANCELLED", cancelledAt });
const apiError = (status: number, code: string) => () => json({ error: { code, message: "x" } }, status);

describe("stopping a monthly donation", () => {
  it("is where the API's cancel links point", () => {
    expect(paths.cancelMonthly).toBe("/donation/cancel");
  });

  it("asks first and sends nothing by itself", async () => {
    const fetchMock = mockApi({ cancel: stoppedAt("2026-12-26T10:00:00.000Z") });
    renderAt(`?token=${TOKEN}`);

    expect(await heading("Stop your monthly donation?")).toBeInTheDocument();
    expect(stopButton()).toBeEnabled();
    expect(screen.getByRole("link", { name: "Keep my monthly donation" })).toHaveAttribute("href", "https://joinwelead.org");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the token once the donor confirms, and says since when it stopped", async () => {
    // 22:30 UTC is already the next day in Greece.
    const fetchMock = mockApi({ cancel: stoppedAt("2026-12-26T22:30:00.000Z") });
    renderAt(`?token=${TOKEN}`);
    await userEvent.click(stopButton());

    const title = await heading("Your monthly donation has stopped");
    expect(title).toHaveFocus();
    expect(screen.getByText("Stopped on 27 December 2026")).toBeInTheDocument();
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();

    expect(cancelCalls(fetchMock)).toHaveLength(1);
    const [, init] = cancelCalls(fetchMock)[0]!;
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
  });

  it("cannot be sent twice while waiting for the answer", async () => {
    let answer!: (response: Response) => void;
    const fetchMock = mockApi({ cancel: () => new Promise<Response>((resolve) => (answer = resolve)) });
    renderAt(`?token=${TOKEN}`);
    await userEvent.click(stopButton());

    const waiting = screen.getByRole("button", { name: "Stopping…" });
    expect(waiting).toBeDisabled();
    await userEvent.click(waiting);
    expect(cancelCalls(fetchMock)).toHaveLength(1);

    answer(stoppedAt("2026-12-26T10:00:00.000Z")());
    expect(await heading("Your monthly donation has stopped")).toBeInTheDocument();
  });
});

describe("a link that does not work", () => {
  it.each([
    ["no token", ""],
    ["an empty token", "?token="],
    ["a cut-off token", `?token=${TOKEN.slice(0, 31)}`],
    ["a token that is too long", `?token=${"x".repeat(129)}`],
  ])("with %s says so without asking the API", async (_name, search) => {
    const fetchMock = mockApi();
    renderAt(search);
    expect(await heading("This link doesn’t work")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Email WE LEAD" })).toHaveAttribute("href", "mailto:hello@joinwelead.org");
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [404, "NOT_FOUND"],
    [400, "VALIDATION_ERROR"],
  ])("says so when the API answers %i", async (status, code) => {
    mockApi({ cancel: apiError(status, code) });
    renderAt(`?token=${TOKEN}`);
    await userEvent.click(stopButton());
    expect(await heading("This link doesn’t work")).toHaveFocus();
  });
});

describe("when the API cannot be reached", () => {
  it.each([
    ["no connection", () => { throw new TypeError("Failed to fetch"); }],
    ["a server error", apiError(500, "INTERNAL_ERROR")],
  ])("%s: never claims it stopped, and lets the donor try again", async (_name, failure: () => Response) => {
    let working = false;
    const fetchMock = mockApi({
      cancel: () => (working ? stoppedAt("2026-12-26T10:00:00.000Z")() : failure()),
    });
    renderAt(`?token=${TOKEN}`);
    await userEvent.click(stopButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t confirm that your monthly donation has stopped.");
    expect(screen.queryByText("Your monthly donation has stopped")).not.toBeInTheDocument();
    expect(stopButton()).toHaveFocus();

    working = true;
    await userEvent.click(stopButton());
    expect(await heading("Your monthly donation has stopped")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(cancelCalls(fetchMock)).toHaveLength(2);
  });
});
