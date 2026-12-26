import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, type AuthClient, type StaffUser } from "../api/auth";
import { reportsApi } from "../api/reportsClient";
import { routes } from "../App";
import { AuthProvider } from "../auth/AuthContext";
import { paths, type Role } from "../routes";

const staff = (role: Role): StaffUser => ({ id: "22222222-2222-4222-8222-222222222222", email: "staff@welead.org", role });

function renderReports(role: Role = "REPORTER") {
  const client: AuthClient = {
    getCurrentUser: vi.fn<AuthClient["getCurrentUser"]>().mockResolvedValue(null),
    login: vi.fn<AuthClient["login"]>(),
    logout: vi.fn<AuthClient["logout"]>(),
  };
  const router = createMemoryRouter(routes, { initialEntries: [paths.reports] });
  render(
    <AuthProvider client={client} initialUser={staff(role)}>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

const exportButton = () => screen.getByRole("button", { name: "Export CSV" });

describe("CSV export on the reports page", () => {
  const saved: { name: string; href: string }[] = [];

  beforeEach(() => {
    saved.length = 0;
    // jsdom has no object URLs and does not download files.
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ name: this.download, href: this.href });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<Role>(["REPORTER", "MANAGER"])("downloads the file for a %s", async (role) => {
    const content = new Blob(["month\r\n"]);
    vi.spyOn(reportsApi, "exportCsv").mockResolvedValue({ filename: "monthly-report-2026-12-26.csv", content });
    renderReports(role);

    await userEvent.click(exportButton());

    await waitFor(() => expect(saved).toEqual([{ name: "monthly-report-2026-12-26.csv", href: "blob:report" }]));
    expect(URL.createObjectURL).toHaveBeenCalledWith(content);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("cannot be clicked twice while the file is on its way", async () => {
    const exportCsv = vi.spyOn(reportsApi, "exportCsv").mockReturnValue(new Promise(() => {}));
    renderReports();

    await userEvent.click(exportButton());

    expect(exportButton()).toBeDisabled();
    await userEvent.click(exportButton());
    expect(exportCsv).toHaveBeenCalledTimes(1);
  });

  it("explains a failure, and works again on the next try", async () => {
    vi.spyOn(reportsApi, "exportCsv")
      .mockRejectedValueOnce(new AuthApiError(0, "NETWORK_ERROR", "Unable to reach the server."))
      .mockResolvedValueOnce({ filename: "monthly-report.csv", content: new Blob() });
    renderReports();

    await userEvent.click(exportButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to reach the server.");
    expect(saved).toEqual([]);

    await userEvent.click(exportButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks for a new sign-in when the session has ended", async () => {
    vi.spyOn(reportsApi, "exportCsv").mockRejectedValue(new AuthApiError(401, "UNAUTHORIZED", "Please sign in."));
    const router = renderReports();

    await userEvent.click(exportButton());

    expect(await screen.findByRole("heading", { level: 1, name: "Staff sign in" })).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: paths.reports });
    expect(saved).toEqual([]);
  });
});
