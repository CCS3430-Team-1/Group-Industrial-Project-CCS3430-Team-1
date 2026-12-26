import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSubscriptions, stopSubscription } from "./subscriptions";

afterEach(() => {
  vi.restoreAllMocks();
});

it("asks for one page with the search", async () => {
  const list = { items: [], page: 2, pageSize: 25, total: 0 };
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(list));

  await expect(
    fetchSubscriptions({ search: "maria", page: 2, pageSize: 25 }),
  ).resolves.toEqual(list);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/v1/admin/subscriptions?page=2&pageSize=25&q=maria",
    expect.objectContaining({ method: "GET", credentials: "include" }),
  );
});

describe("stopSubscription", () => {
  const ID = "33333333-3333-4333-8333-333333333333";

  it("accepts an empty answer", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(stopSubscription(ID)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/admin/subscriptions/${ID}/cancel`,
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });

  it("passes on a refusal", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ error: {} }, { status: 403 }),
    );
    await expect(stopSubscription(ID)).rejects.toMatchObject({ status: 403 });
  });
});
