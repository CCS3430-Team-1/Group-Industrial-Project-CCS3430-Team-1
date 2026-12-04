/**
 * Language rules, kept free of i18next so they are easy to test.
 *
 * English is the reference. Another language is offered only once its file
 * has every English key, so a donor never sees a page that mixes languages
 * (the same rule as the API's e-mails). Greek arrives in T26 (#37): fill in
 * locales/el.json and it switches on by itself.
 */

export const DEFAULT_LANGUAGE = "en";
export const LANGUAGES = ["en", "el"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Query parameter and storage key that choose the language. */
export const LANGUAGE_PARAM = "lang";
export const LANGUAGE_STORAGE_KEY = "welead.lang";

type Messages = { readonly [key: string]: string | Messages };

/** Dotted paths of every text in a messages object, e.g. "result.success.title". */
export function messageKeys(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [prefix + key] : messageKeys(value, `${prefix}${key}.`),
  );
}

function lookup(messages: Messages, key: string): unknown {
  return key.split(".").reduce<unknown>(
    (node, part) => (node && typeof node === "object" ? (node as Messages)[part] : undefined),
    messages,
  );
}

/** True when `candidate` has a non-empty text for every key of `reference`. */
export function isComplete(reference: Messages, candidate: Messages): boolean {
  return messageKeys(reference).every((key) => {
    const value = lookup(candidate, key);
    return typeof value === "string" && value.trim() !== "";
  });
}

/** The `{{name}}` placeholders in a text, sorted, so translations can be checked against English. */
export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1] ?? "").sort();
}

/**
 * First candidate (e.g. ?lang=, saved choice, browser languages) whose primary
 * subtag is available: "el-GR" picks "el". Falls back to English.
 */
export function pickLanguage(
  candidates: readonly (string | null | undefined)[],
  available: readonly string[],
): string {
  for (const candidate of candidates) {
    const primary = candidate?.trim().toLowerCase().split("-")[0];
    if (primary && available.includes(primary)) return primary;
  }
  return DEFAULT_LANGUAGE;
}
