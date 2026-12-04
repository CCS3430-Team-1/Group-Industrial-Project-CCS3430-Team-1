import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, createAuthClient } from "./auth";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { ...init, headers });
}

describe("createAuthClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches the current user with credentials included", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        id: "11111111-1111-4111-8111-111111111111",
        email: "manager@welead.org",
        role: "MANAGER",
      }),
    );

    const client = createAuthClient("/api/v1");
    const user = await client.getCurrentUser();

    expect(user).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      email: "manager@welead.org",
      role: "MANAGER",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/me",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      }),
    );
  });

  it("returns null from getCurrentUser on 401", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(
        { error: { code: "UNAUTHORIZED", message: "Please log in." } },
        { status: 401 },
      ),
    );

    const client = createAuthClient("/api/v1");
    await expect(client.getCurrentUser()).resolves.toBeNull();
  });

  it("posts trimmed email and password to /auth/login with credentials included", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        id: "22222222-2222-4222-8222-222222222222",
        email: "reporter@welead.org",
        role: "REPORTER",
      }),
    );

    const client = createAuthClient("/api/v1");
    const user = await client.login({
      email: "  reporter@welead.org  ",
      password: "ChangeMe123!",
    });

    expect(user.role).toBe("REPORTER");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          email: "reporter@welead.org",
          password: "ChangeMe123!",
        }),
      }),
    );
  });

  it("throws AuthApiError with details and Retry-After on failed login", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(
        { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } },
        { status: 429, headers: { "Retry-After": "120" } },
      ),
    );

    const client = createAuthClient("/api/v1");
    await expect(
      client.login({ email: "manager@welead.org", password: "wrong" }),
    ).rejects.toMatchObject({
      name: "AuthApiError",
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many attempts. Try again later.",
      retryAfterSeconds: 120,
    });
  });

  it("throws NETWORK_ERROR when fetch rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const client = createAuthClient("/api/v1");
    await expect(
      client.login({ email: "manager@welead.org", password: "ChangeMe123!" }),
    ).rejects.toBeInstanceOf(AuthApiError);
  });

  it("calls POST /auth/logout and accepts 204", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = createAuthClient("/api/v1");
    await expect(client.logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/logout",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
  });
});
