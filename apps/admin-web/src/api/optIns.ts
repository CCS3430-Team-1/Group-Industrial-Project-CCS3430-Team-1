import type { ListQuery, OptInList } from "../types";
import { fetchList, postJson } from "./request";

export const OPT_INS_EXPORT_PATH = "/admin/opt-ins/export";

export function fetchOptIns(
  query: ListQuery,
  signal?: AbortSignal,
): Promise<OptInList> {
  return fetchList<OptInList>("/admin/opt-ins", query, signal);
}

/** Records that somebody left the newsletter. */
export function removeOptIn(email: string): Promise<void> {
  return postJson("/admin/opt-ins/withdraw", { email });
}
