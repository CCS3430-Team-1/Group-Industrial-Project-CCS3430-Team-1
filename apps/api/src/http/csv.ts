import type { Response } from "express";

export type CsvValue = string | number | boolean | null;

/** Excel reads a CSV as UTF-8 (Greek names) only when it starts with this mark. */
const BYTE_ORDER_MARK = "\uFEFF";

/**
 * Donors type their own names, and spreadsheets run a cell that starts with
 * one of these as a formula. A leading apostrophe makes it plain text.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

function toCell(value: CsvValue): string {
  if (value === null) return "";
  if (typeof value !== "string") return String(value);
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV text with a header row, in the order of `columns` (RFC 4180). */
export function toCsv<K extends string>(columns: readonly K[], rows: readonly Record<K, CsvValue>[]): string {
  const lines = [columns.join(","), ...rows.map((row) => columns.map((column) => toCell(row[column])).join(","))];
  return `${BYTE_ORDER_MARK}${lines.join("\r\n")}\r\n`;
}

/** Sends the contract's `CsvFile` response: a download named `<name>-<yyyy-mm-dd>.csv` (UTC date). */
export function sendCsv(res: Response, name: string, csv: string): void {
  const date = new Date().toISOString().slice(0, 10);
  res.set("Content-Disposition", `attachment; filename="${name}-${date}.csv"`).type("text/csv").send(csv);
}
