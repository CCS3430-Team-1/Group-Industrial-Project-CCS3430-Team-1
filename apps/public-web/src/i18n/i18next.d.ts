import "i18next";
import type en from "./locales/en.json";

// English is the reference language: t() only accepts keys that exist in
// en.json, so a typo or a removed key fails the type check.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof en };
  }
}
