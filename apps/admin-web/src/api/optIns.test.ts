import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOptIns, removeOptIn } from "./optIns";

const EMPTY_LIST = { items: [], page: 1, pageSize: 25, total: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fetchOptIns", () => {
  it.each([
    ["", "/api/v1/admin/opt-ins?page=1&pageSize=25"],
    ["maria", "/api/v1/admin/opt-ins?page=1&pageSize=25&q=maria"],
  ])("asks for one page with the search '%s'", async (search, url) => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(EMPTY_LIST));

    await expect(
      fetchOptIns({ search, page: 1, pageSize: 25 }),
    ).resolves.toEqual(EMPTY_LIST);
    expect(fetchMock).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });
});

describe("removeOptIn", () => {
  it("sends the e-mail in the body and accepts an empty answer", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(removeOptIn("maria@example.org")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/opt-ins/withdraw",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "maria@example.org" }),
      }),
    );
  });

  it("passes on a refusal", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ error: {} }, { status: 403 }),
    );
    await expect(removeOptIn("maria@example.org")).rejects.toMatchObject({
      status: 403,
    });
  });
});
