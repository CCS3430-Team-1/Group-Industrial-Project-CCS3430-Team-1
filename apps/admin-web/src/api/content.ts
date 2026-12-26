import type { Locale, PageContent } from "../types";
import { fetchJson, putJson } from "./request";

export function fetchContent(
  locale: Locale,
  signal?: AbortSignal,
): Promise<PageContent> {
  return fetchJson<PageContent>(`/admin/content?locale=${locale}`, signal);
}

export function saveContent(content: PageContent): Promise<PageContent> {
  return putJson<PageContent>("/admin/content", content);
}
