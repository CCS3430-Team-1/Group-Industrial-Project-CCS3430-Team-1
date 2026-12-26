import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins the class names and leaves out empty values", () => {
    expect(cn("a", false, "b", null, undefined, "", "c")).toBe("a b c");
    expect(cn(false, undefined)).toBe("");
  });
});
