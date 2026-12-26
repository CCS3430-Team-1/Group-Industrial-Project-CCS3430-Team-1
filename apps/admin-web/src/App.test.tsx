import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AuthApiError, type AuthClient, type StaffUser } from "./api/auth";
import { routes } from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { paths } from "./routes";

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
  it("gives MANAGER full navigation and access to donations, opt-ins, content, and reports", async () => {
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
      within(nav).getByRole("link", { name: "Opt-ins" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Content" }),
    ).toBeInTheDocument();
    expect(
      within(nav).getByRole("link", { name: "Reports" }),
    ).toBeInTheDocument();

    // Donations table filters still work cleanly in the manager workspace.
    await user.selectOptions(screen.getByLabelText("Status"), "FAILED");
    expect(screen.queryByText("Maria K.")).not.toBeInTheDocument();
    expect(screen.getAllByText("Anna D.").length).toBeGreaterThan(0);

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

  it("filters and sorts donations by email, reference, type, and inclusive date range", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(MANAGER_USER),
    });
    renderAdminApp(paths.donations, client);

    await screen.findByRole("heading", { level: 1, name: "Donations" });

    let rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("WL-2026-003");
    await user.selectOptions(screen.getByLabelText("Sort by"), "oldest");
    rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("WL-2026-008");

    const search = screen.getByLabelText("Search");
    await user.type(search, "nikos.p@example.org");
    expect(screen.getAllByText("Nikos P.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Maria K.")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "WL-2026-012");
    expect(screen.getByText("Ioanna L.")).toBeInTheDocument();
    expect(screen.queryByText("Nikos P.")).not.toBeInTheDocument();

    await user.clear(search);
    await user.selectOptions(screen.getByLabelText("Sort by"), "newest");
    await user.selectOptions(screen.getByLabelText("Type"), "Monthly");
    expect(screen.getAllByText("Maria K.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Nikos P.")).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Type"), "");
    await user.type(screen.getByLabelText("From date"), "2026-12-02");
    await user.type(screen.getByLabelText("To date"), "2026-12-03");
    expect(screen.getByText("Nikos P.")).toBeInTheDocument();
    expect(screen.getByText("Anna D.")).toBeInTheDocument();
    expect(screen.queryByText("Maria K.")).not.toBeInTheDocument();
  });

  it("paginates donation rows on the frontend", async () => {
    const user = userEvent.setup();
    const client = createMockAuthClient({
      getCurrentUser: vi
        .fn<AuthClient["getCurrentUser"]>()
        .mockResolvedValue(MANAGER_USER),
    });
    renderAdminApp(paths.donations, client);

    await screen.findByRole("heading", { level: 1, name: "Donations" });

    expect(screen.getAllByRole("row")).toHaveLength(9);
    expect(screen.getByText("1–8 / 16")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    await user.selectOptions(screen.getByLabelText("Rows per page"), "5");
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByText("1–5 / 16")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByText("6–10 / 16")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByText("11–15 / 16")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("16–16 / 16")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("11–15 / 16")).toBeInTheDocument();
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
      within(nav).queryByRole("link", { name: "Opt-ins" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Content" }),
    ).not.toBeInTheDocument();
  });

  it.each([paths.donations, paths.optIns, paths.content])(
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
