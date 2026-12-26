import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOptIns } from "./optIns";

const EMPTY_LIST = { items: [], page: 1, pageSize: 25, total: 0 };

describe("fetchOptIns", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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
