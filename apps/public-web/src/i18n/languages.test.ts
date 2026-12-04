import { describe, expect, it } from "vitest";
import { availableLanguages } from ".";
import el from "./locales/el.json";
import en from "./locales/en.json";
import { isComplete, messageKeys, pickLanguage, placeholders } from "./languages";

function lookup(messages: object, key: string): unknown {
  return key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], messages);
}

describe("translation files", () => {
  it("English has no empty texts", () => {
    for (const key of messageKeys(en)) expect(String(lookup(en, key)).trim(), key).not.toBe("");
  });

  it("Greek only uses keys that exist in English, with the same placeholders", () => {
    const english = new Set(messageKeys(en));
    for (const key of messageKeys(el)) {
      expect(english.has(key), `el.json has unknown key ${key}`).toBe(true);
      expect(placeholders(String(lookup(el, key))), key).toEqual(placeholders(String(lookup(en, key))));
    }
  });

  it("offers Greek only once it is complete", () => {
    expect(availableLanguages.includes("el")).toBe(isComplete(en, el));
    expect(availableLanguages).toContain("en");
  });
});

describe("isComplete", () => {
  const reference = { a: "A", b: { c: "C" } };

  it("needs every key with a non-empty text", () => {
    expect(isComplete(reference, { a: "Α", b: { c: "Γ" } })).toBe(true);
    expect(isComplete(reference, { a: "Α" })).toBe(false);
    expect(isComplete(reference, { a: "Α", b: { c: " " } })).toBe(false);
    expect(isComplete(reference, {})).toBe(false);
  });
});

describe("pickLanguage", () => {
  it("takes the first available candidate by primary subtag", () => {
    expect(pickLanguage(["fr", "el-GR", "en"], ["en", "el"])).toBe("el");
    expect(pickLanguage([null, undefined, "EN-us"], ["en"])).toBe("en");
  });

  it("falls back to English", () => {
    expect(pickLanguage(["el"], ["en"])).toBe("en");
    expect(pickLanguage([], ["en", "el"])).toBe("en");
  });
});

describe("placeholders", () => {
  it("lists {{name}} placeholders", () => {
    expect(placeholders("© {{year}} WE LEAD {{ name }}")).toEqual(["name", "year"]);
  });
});
