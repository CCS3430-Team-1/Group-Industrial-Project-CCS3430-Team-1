import { beforeEach, describe, expect, it, vi } from "vitest";
import { goToCheckout } from "./navigation";

const assign = vi.fn();

beforeEach(() => {
  assign.mockClear();
  vi.stubGlobal("window", { location: { href: "http://localhost:5173/donation", assign } });
});

describe("goToCheckout", () => {
  it.each([
    ["https://demo.vivapayments.com/web/checkout?ref=123", "https://demo.vivapayments.com/web/checkout?ref=123"],
    ["/donation/result?s=123", "http://localhost:5173/donation/result?s=123"],
  ])("follows %s", (url, target) => {
    expect(goToCheckout(url)).toBe(true);
    expect(assign).toHaveBeenCalledExactlyOnceWith(target);
  });

  it.each(["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "https://"])("refuses %s", (url) => {
    expect(goToCheckout(url)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});
