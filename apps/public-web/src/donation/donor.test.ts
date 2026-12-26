import { describe, expect, it } from "vitest";
import { validateEmail, validateName } from "./donor";

describe("validateName", () => {
  it.each([
    ["", "required"],
    ["   ", "required"],
    [" M ", "short"],
    ["Jo", null],
    ["Μαρία Παπαδοπούλου", null],
    ["a".repeat(120), null],
    [`  ${"a".repeat(120)}  `, null],
    ["a".repeat(121), "long"],
  ])("%j gives %s", (name, error) => {
    expect(validateName(name)).toBe(error);
  });
});

describe("validateEmail", () => {
  it.each([
    ["", "required"],
    ["  ", "required"],
    ["maria", "invalid"],
    ["maria@", "invalid"],
    ["maria@example", "invalid"],
    ["maria@example.", "invalid"],
    ["maria@example..com", "invalid"],
    ["maria@@example.com", "invalid"],
    ["maria papa@example.com", "invalid"],
    ["maria@example.com", null],
    [" maria+give@mail.example.gr ", null],
    [`${"a".repeat(242)}@example.com`, null],
    [`${"a".repeat(243)}@example.com`, "long"],
  ])("%j gives %s", (email, error) => {
    expect(validateEmail(email)).toBe(error);
  });
});
