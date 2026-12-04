/**
 * Sends the browser to the provider's hosted checkout. Only http(s) URLs are
 * followed, so a bad API answer can never run script. A module of its own so
 * tests can replace it.
 */
export function goToCheckout(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, window.location.href);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  window.location.assign(parsed.href);
  return true;
}
