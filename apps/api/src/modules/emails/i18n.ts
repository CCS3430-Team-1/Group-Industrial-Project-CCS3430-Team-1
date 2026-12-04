import { DEFAULT_LOCALE, type Locale } from "../donations/donation.types.js";
import { el } from "./locales/el.js";
import { en, type MessageKey, type Messages } from "./locales/en.js";

export const CATALOGS: Record<Locale, Partial<Messages>> = { en, el };

const MESSAGE_KEYS = Object.keys(en) as MessageKey[];

/** Number and date formats for each language. */
const INTL_LOCALES: Record<Locale, string> = { en: "en-GB", el: "el-GR" };

/** WE LEAD is in Athens, so e-mails show Greek time. */
export const EMAIL_TIME_ZONE = "Europe/Athens";

/** A language is used once all of its texts are translated; until then English. */
export function emailLocale(locale: Locale): Locale {
  const catalog = CATALOGS[locale];
  return MESSAGE_KEYS.every((key) => catalog[key] !== undefined) ? locale : DEFAULT_LOCALE;
}

export interface Translator {
  /** The language actually used. */
  locale: Locale;
  /** The text for `key`, with `{param}` placeholders filled in. */
  t(key: MessageKey, params?: Record<string, string>): string;
  money(cents: number, currency: string): string;
  /** A day, e.g. `4 December 2026`. */
  date(when: Date): string;
  /** A day and time with the time zone, e.g. `4 December 2026 at 17:31 EET`. */
  dateTime(when: Date): string;
  /** A calendar date stored at midnight UTC, such as a subscription's next charge day. */
  calendarDay(day: Date): string;
}

export function translator(requested: Locale): Translator {
  const locale = emailLocale(requested);
  const messages = CATALOGS[locale] as Messages;
  const intl = INTL_LOCALES[locale];

  return {
    locale,
    t: (key, params = {}) =>
      messages[key].replace(/\{(\w+)\}/g, (placeholder, name: string) => params[name] ?? placeholder),
    money: (cents, currency) => new Intl.NumberFormat(intl, { style: "currency", currency }).format(cents / 100),
    date: (when) => new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: EMAIL_TIME_ZONE }).format(when),
    dateTime: (when) =>
      new Intl.DateTimeFormat(intl, {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: EMAIL_TIME_ZONE,
      }).format(when) +
      " " +
      timeZoneName(intl, when),
    calendarDay: (day) => new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "UTC" }).format(day),
  };
}

/** `EET` in winter, `EEST` in summer. */
function timeZoneName(intl: string, when: Date): string {
  const parts = new Intl.DateTimeFormat(intl, { timeZone: EMAIL_TIME_ZONE, timeZoneName: "short" }).formatToParts(when);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? EMAIL_TIME_ZONE;
}
