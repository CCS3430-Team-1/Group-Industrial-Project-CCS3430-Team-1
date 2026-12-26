import { z } from "zod";
import { DEFAULT_LOCALE, type Locale } from "../donations/donation.types.js";
import type { ContentUpdate } from "./content.schema.js";

/** One row of `content_blocks`. */
export interface ContentBlockRow {
  key: string;
  locale: string;
  value: unknown;
  updatedAt: Date;
}

/** New value for one block of one language. */
export interface ContentBlockUpdate {
  key: string;
  value: unknown;
}

export interface ContentRepository {
  /** All blocks stored for any of the given locales. */
  findByLocales(locales: readonly string[]): Promise<ContentBlockRow[]>;
  /** Writes the blocks of one language, all or none, and records which staff user did it. */
  save(locale: string, blocks: readonly ContentBlockUpdate[], updatedBy: string): Promise<void>;
}

/**
 * How each `content_blocks.key` stores its `value` (jsonb), as written by
 * db/seed.ts and by `updatePageContent` below.
 */
const blockValues = {
  whyDonate: z.object({ text: z.string() }),
  impactNumbers: z.array(z.object({ value: z.string(), label: z.string() })),
  iban: z.object({ iban: z.string() }),
  accountHolder: z.object({ name: z.string() }),
} as const;

type BlockKey = keyof typeof blockValues;
type BlockValue<K extends BlockKey> = z.infer<(typeof blockValues)[K]>;

/** `PageContent` in the contract. */
export interface PageContent {
  locale: Locale;
  whyDonate: string;
  impactNumbers: { value: string; label: string }[];
  iban: string;
  accountHolder: string;
  updatedAt: string;
}

/** Page content is missing or malformed in the database: an operator problem, never the donor's. */
export class ContentUnavailableError extends Error {
  constructor(key: string, locale: Locale) {
    super(`Content block "${key}" is missing or invalid for locale "${locale}" and for the "${DEFAULT_LOCALE}" fallback.`);
    this.name = "ContentUnavailableError";
  }
}

export class ContentService {
  constructor(private readonly content: ContentRepository) {}

  /**
   * Content for the donation page. Each block comes in the requested
   * language, or in English when that language has no valid version yet.
   */
  async getPageContent(locale: Locale): Promise<PageContent> {
    const locales = locale === DEFAULT_LOCALE ? [locale] : [locale, DEFAULT_LOCALE];
    const rows = await this.content.findByLocales(locales);
    let updatedAt = new Date(0);

    const pick = <K extends BlockKey>(key: K): BlockValue<K> => {
      for (const candidate of locales) {
        const row = rows.find((r) => r.key === key && r.locale === candidate);
        if (!row) continue;
        const parsed = blockValues[key].safeParse(row.value);
        if (!parsed.success) {
          console.warn(`Content block "${key}" (${candidate}) has an unexpected shape; trying fallback.`);
          continue;
        }
        if (row.updatedAt > updatedAt) updatedAt = row.updatedAt;
        return parsed.data as BlockValue<K>;
      }
      throw new ContentUnavailableError(key, locale);
    };

    const whyDonate = pick("whyDonate");
    const impactNumbers = pick("impactNumbers");
    const iban = pick("iban");
    const accountHolder = pick("accountHolder");

    return {
      locale,
      whyDonate: whyDonate.text,
      impactNumbers: impactNumbers.map(({ value, label }) => ({ value, label })),
      // Shown to donors for copying: the electronic format, without spaces.
      iban: iban.iban.replace(/\s+/g, "").toUpperCase(),
      accountHolder: accountHolder.name,
      updatedAt: updatedAt.toISOString(),
    };
  }

  /** Replaces the content of one language and returns it as saved. The other language is not touched. */
  async updatePageContent(input: ContentUpdate, updatedBy: string): Promise<PageContent> {
    const values: { [K in BlockKey]: BlockValue<K> } = {
      whyDonate: { text: input.whyDonate },
      impactNumbers: input.impactNumbers,
      iban: { iban: input.iban },
      accountHolder: { name: input.accountHolder },
    };
    const blocks = Object.entries(values).map(([key, value]) => ({ key, value }));
    await this.content.save(input.locale, blocks, updatedBy);
    return this.getPageContent(input.locale);
  }
}
