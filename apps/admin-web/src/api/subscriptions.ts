import type { ListQuery, SubscriptionList } from "../types";
import { fetchList, postJson } from "./request";

/** Monthly donations that are still running. */
export function fetchSubscriptions(
  query: ListQuery,
  signal?: AbortSignal,
): Promise<SubscriptionList> {
  return fetchList<SubscriptionList>("/admin/subscriptions", query, signal);
}

export function stopSubscription(id: string): Promise<void> {
  return postJson(`/admin/subscriptions/${encodeURIComponent(id)}/cancel`);
}
