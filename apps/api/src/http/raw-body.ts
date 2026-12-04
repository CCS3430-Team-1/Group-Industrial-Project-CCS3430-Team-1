import type { IncomingMessage } from "node:http";

const RAW_BODY = Symbol("rawBody");

type WithRawBody = IncomingMessage & { [RAW_BODY]?: string };

/**
 * `verify` hook for express.json: keeps the exact request text next to the
 * parsed body. Webhooks need it because Viva's 16-digit order codes are JSON
 * numbers that JSON.parse rounds.
 */
export function keepRawBody(req: IncomingMessage, _res: unknown, buf: Buffer): void {
  (req as WithRawBody)[RAW_BODY] = buf.toString("utf8");
}

export function rawBodyOf(req: IncomingMessage): string | undefined {
  return (req as WithRawBody)[RAW_BODY];
}
