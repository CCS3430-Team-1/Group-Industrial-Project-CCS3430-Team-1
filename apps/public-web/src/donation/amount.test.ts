import { describe, expect, it } from "vitest";
import { formatEuros, parseEuros, validateAmount } from "./amount";
import { validateEmail, validateName } from "./donor";

describe("parseEuros", () => {
  it.each([
    ["20", 2000],
    ["20.5", 2050],
    ["20,50", 2050],
    ["19.99", 1999],
    [" €12 ", 1200],
    ["10000", 1_000_000],
  ])("%s -> %i cents", (input, cents) => {
    expect(parseEuros(input)).toBe(cents);
  });

  it.each(["", "abc", "1.234", "1,000.00", "-5", "5e2", "12.", ".5"])("rejects %j", (input) => {
    expect(parseEuros(input)).toBeNull();
  });
});

describe("validateAmount", () => {
  it("applies the 5 to 10,000 EUR range", () => {
    expect(validateAmount("")).toEqual({ error: "required" });
    expect(validateAmount("x")).toEqual({ error: "format" });
    expect(validateAmount("4.99")).toEqual({ error: "min" });
    expect(validateAmount("5")).toEqual({ cents: 500 });
    expect(validateAmount("10000")).toEqual({ cents: 1_000_000 });
    expect(validateAmount("10000.01")).toEqual({ error: "max" });
  });
});

describe("formatEuros", () => {
  it("drops cents for whole euros", () => {
    expect(formatEuros(2000, "en")).toBe("€20");
    expect(formatEuros(1250, "en")).toBe("€12.50");
  });
});

describe("donor fields", () => {
  it("checks the name", () => {
    expect(validateName("  ")).toBe("required");
    expect(validateName("A")).toBe("short");
    expect(validateName("x".repeat(121))).toBe("long");
    expect(validateName(" Maria Papadopoulou ")).toBeNull();
  });

  it("checks the e-mail", () => {
    expect(validateEmail("")).toBe("required");
    expect(validateEmail("maria@")).toBe("invalid");
    expect(validateEmail("maria@example")).toBe("invalid");
    expect(validateEmail(`${"x".repeat(250)}@example.com`)).toBe("long");
    expect(validateEmail(" maria@example.com ")).toBeNull();
  });
});
