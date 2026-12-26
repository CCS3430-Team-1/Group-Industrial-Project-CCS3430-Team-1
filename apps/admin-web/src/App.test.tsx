import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, type AuthClient, type StaffUser } from "./api/auth";
import { fetchContent } from "./api/content";
import { fetchDonations } from "./api/donations";
import { fetchOptIns } from "./api/optIns";
import { fetchSubscriptions } from "./api/subscriptions";
import { reportsApi } from "./api/reportsClient";
import { routes } from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { paths } from "./routes";
import type { DonationList } from "./types";

vi.mock("./api/donations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/donations")>()),
  fetchDonations: vi.fn(),
}));

vi.mock("./api/content", () => ({
  fetchContent: vi.fn(),
  saveContent: vi.fn(),
}));

vi.mock("./api/optIns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/optIns")>()),
  fetchOptIns: vi.fn(),
}));

vi.mock("./api/subscriptions", () => ({
  fetchSubscriptions: vi.fn(),
  stopSubscription: vi.fn(),
}));

vi.mock("./api/reportsClient", () => ({
  reportsApi: { getFigures: vi.fn() },
}));

const DONATION_LIST: DonationList = {
  items: [
    {
      ref: "d_8fK2xQ9mLp3T",
      createdAt: "2026-12-01T10:00:00.000Z",
      paidAt: "2026-12-01T10:01:00.000Z",
      fullName: "Maria K.",
      email: "maria.k@example.org",
      amountCents: 5000,
      type: "MONTHLY",
      status: "PAID",
      newsletterOptIn: true,
    },
  ],
  page: 1,
  pageSize: 25,
  total: 1,
};

beforeEach(() => {
  vi.mocked(fetchDonations).mockReset().mockResolvedValue(DONATION_LIST);
  vi.mocked(fetchContent).mockReset().mockResolvedValue({
    locale: "en",
    whyDonate: "Why text",
    impactNumbers: [],
    iban: "GR1601101250000000012300695",
    accountHolder: "WE LEAD",
  });
  vi.mocked(fetchOptIns)
    .mockReset()
    .mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
  vi.mocked(fetchSubscriptions)
    .mockReset()
    .mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
  vi.mocked(reportsApi.getFigures)
    .mockReset()
    .mockResolvedValue({
      totals: { totalAmountCents: 0, donationCount: 0, averageAmountCents: 0 },
      months: [],
      split: {
        oneOff: { count: 0, amountCents: 0 },
        monthly: { count: 0, amountCents: 0 },
      },
    });
});

const MANAGER_USER: StaffUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "manager@welead.org",
  role: "MANAGER",
};

const REPORTER_USER: StaffUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "reporter@welead.org",
  role: "REPORTER",
};

function createMockAuthClient(overrides: Partial<AuthClient> = {}): AuthClient {
  return {
    getCurrentUser: vi
      .fn<AuthClient["getCurrentUser"]>()
      .mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>().mockResolvedValue(MANAGER_USER),
    logout: vi.fn<AuthClient["logout"]>().mockResolvedValue(undefined),
    ...overrides,
  };
}

function renderAdminApp(
  initialPath: string,
  client: AuthClient = createMockAuthClient(),
) {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  render(
    <AuthProvider client={client}>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return { router, client };
}

describe("Admin login and auth API integration", () => {
  it.each([
    paths.home,
    paths.donations,
    paths.subscriptions,
    paths.optIns,
    paths.content,
    paths.reports,
  ])(
    "redirects unauthenticated visitor at %s to /login",
    async (protectedPath) => {
      const { router } = renderAdminApp(protectedPath);

      expect(
        await screen.findByRole("heading", { level: 1, name: "Staff sign in" }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(paths.login);
    },
  );

  it("validates empty and malformed credentials before calling the auth API", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient();
    renderAdminApp(paths.login, client);

    await screen.findByRole("heading", { level: 1, name: "Staff sign in" });
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByText("Unable to sign in")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Enter your work email\./).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/Enter your password\./).length).toBeGreaterThan(
      0,
    );
    expect(client.login).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Work email/), "not-an-email");
    await user.type(screen.getByLabelText(/Password/), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      screen.getAllByText(/Enter a valid work email address\./).length,
    ).toBeGreaterThan(0);
    expect(client.login).not.toHaveBeenCalled();
  });

  it("displays API authentication errors (401 and 429 rate limiting)", async () => {
    const user = userEvent.setup();
    const login = vi
      .fn<AuthClient["login"]>()
      .mockRejectedValueOnce(
        new AuthApiError(401, "UNAUTHORIZED", "Wrong e-mail or password."),
      )
      .mockRejectedValueOnce(
        new AuthApiError(
          429,
          "RATE_LIMITED",
          "Too many attempts. Try again later.",
          [],
          120,
        ),
      );
    const client = createMockAuthClient({ login });
    renderAdminApp(paths.login, client);

    await screen.findByRole("heading", { level: 1, name: "Staff sign in" });
    await user.type(screen.getByLabelText(/Work email/), "manager@welead.org");
    await user.type(screen.getByLabelText(/Password/), "WrongPass!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("Wrong e-mail or password."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText(
        "Too many attempts. Try again later. Try again in about 2 minutes.",
      ),
    ).toBeInTheDocument();
  });

  it("signs in a MANAGER and redirects to the originally requested manager page", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      login: vi.fn<AuthClient["login"]>().mockResolvedValue(MANAGER_USER),
    });
    const { router } = renderAdminApp(paths.content, client);

    expect(
      await screen.findByText("Please sign in to access the requested page."),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Work email/), "manager@welead.org");
    await user.type(screen.getByLabelText(/Password/), "ChangeMe123!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Page content" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.content);
    expect(client.login).toHaveBeenCalledWith({
      email: "manager@welead.org",
      password: "ChangeMe123!",
    });
  });

  it("signs in a REPORTER and sends them to /reports even if they requested a manager page", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      login: vi.fn<AuthClient["login"]>().mockResolvedValue(REPORTER_USER),
    });
    const { router } = renderAdminApp(paths.donations, client);

    await screen.findByRole("heading", { level: 1, name: "Staff sign in" });
    await user.type(screen.getByLabelText(/Work email/), "reporter@welead.org");
    await user.type(screen.getByLabelText(/Password/), "ChangeMe123!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Reports" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.reports);
  });

  it("signs out through the auth API and returns to /login", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(MANAGER_USER),
    });
    const { router } = renderAdminApp(paths.donations, client);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Donations" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(client.logout).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Staff sign in" }),
    ).toBeInTheDocument();
    expect(screen.getByText("You have been signed out.")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.login);
  });
});

describe("Role-based route guards", () => {
  it("gives MANAGER full navigation and access to every page", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(MANAGER_USER),
    });
    const { router } = renderAdminApp(paths.home, client);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Donations" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.donations);

    const nav = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(
      within(nav).getByRole("link", { name: "Donations" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Monthly" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Opt-ins" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Content" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Reports" }),
    ).toBeInTheDocument();

    expect(await screen.findByText("Maria K.")).toBeInTheDocument();

    await user.click(within(nav).getByRole("link", { name: "Monthly" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Monthly donations",
      }),
    ).toBeInTheDocument();

    await user.click(within(nav).getByRole("link", { name: "Opt-ins" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Newsletter opt-ins",
      }),
    ).toBeInTheDocument();

    await user.click(within(nav).getByRole("link", { name: "Reports" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Reports" }),
    ).toBeInTheDocument();
  });

  it("restricts REPORTER navigation to Reports and redirects / to /reports", async () => {
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(REPORTER_USER),
    });
    const { router } = renderAdminApp(paths.home, client);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Reports" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.reports);

    const nav = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(
      within(nav).getByRole("link", { name: "Reports" }),
    ).toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Donations" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Monthly" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Opt-ins" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Content" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    paths.donations,
    paths.subscriptions,
    paths.optIns,
    paths.content,
  ])(
    "blocks REPORTER from manager-only route %s with a 403 access-restricted view",
    async (managerOnlyPath) => {
      const user = userEvent.setup();
      const client = createMockAuthClient({
        getCurrentUser: vi
          .fn<AuthClient["getCurrentUser"]>()
          .mockResolvedValue(REPORTER_USER),
      });
      const { router } = renderAdminApp(managerOnlyPath, client);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Access restricted",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText("403 Forbidden")).toBeInTheDocument();
      expect(screen.queryByText("Maria K.")).not.toBeInTheDocument();
      expect(fetchDonations).not.toHaveBeenCalled();
      expect(fetchSubscriptions).not.toHaveBeenCalled();
      expect(fetchOptIns).not.toHaveBeenCalled();
      expect(fetchContent).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("heading", { level: 1, name: "Donations" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { level: 1, name: "Newsletter opt-ins" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { level: 1, name: "Page content" }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("link", { name: "Go to Reports" }));
      expect(
        await screen.findByRole("heading", { level: 1, name: "Reports" }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(paths.reports);
    },
  );

  it("redirects an already-authenticated user away from /login", async () => {
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(REPORTER_USER),
    });
    const { router } = renderAdminApp(paths.login, client);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Reports" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(paths.reports);
  });
});
