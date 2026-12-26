import { afterEach, describe, expect, it, vi } from "vitest";
import type { PageContent } from "../types";
import { fetchContent, saveContent } from "./content";

const CONTENT: PageContent = {
  locale: "el",
  whyDonate: "Why text",
  impactNumbers: [],
  iban: "GR1601101250000000012300695",
  accountHolder: "WE LEAD",
};

describe("content API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks for the content of one language", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(CONTENT));

    await expect(fetchContent("el")).resolves.toEqual(CONTENT);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/content?locale=el",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });

  it("sends the content as JSON", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(CONTENT));

    await saveContent(CONTENT);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/content",
      expect.objectContaining({
        method: "PUT",
        credentials: "include",
        body: JSON.stringify(CONTENT),
      }),
    );
  });

  it("passes on the fields the API refuses", async () => {
    const details = [{ field: "iban", message: "This IBAN is not valid." }];
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ error: { details } }, { status: 400 }),
    );

    await expect(saveContent(CONTENT)).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      details,
    });
  });
});
