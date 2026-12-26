import type { OptInList, OptInQuery } from "../types";
import { fetchJson } from "./request";

export const OPT_INS_EXPORT_PATH = "/admin/opt-ins/export";

export function fetchOptIns(
  query: OptInQuery,
  signal?: AbortSignal,
): Promise<OptInList> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set("q", query.search);
  return fetchJson<OptInList>(`/admin/opt-ins?${params}`, signal);
}
