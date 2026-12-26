/** Stands in for `node:crypto` in the browser: the one call the API code used here needs. */
export function randomBytes(size: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return {
    toString(encoding: "base64url"): string {
      if (encoding !== "base64url") throw new Error(`No ${String(encoding)} in the demo.`);
      return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    },
  };
}
