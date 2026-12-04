import { createHash, randomBytes } from "node:crypto";

/**
 * Self-service cancel links. The token (43 characters, 256 random bits) goes
 * only into the donor's confirmation e-mail; the database keeps its SHA-256
 * hash (`subscriptions.cancel_token_hash`), so a database leak does not let
 * anyone cancel a donor's subscription.
 */
export function newCancelToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashCancelToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
