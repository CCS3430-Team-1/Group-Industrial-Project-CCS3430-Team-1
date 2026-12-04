import { z } from "zod";
import type { PaymentNotification } from "../payment-provider.js";

/** Viva webhook event types the API acts on. */
export const VIVA_EVENT = {
  TRANSACTION_PAYMENT_CREATED: 1796,
  TRANSACTION_FAILED: 1798,
} as const;

const eventTypeSchema = z.looseObject({
  EventTypeId: z.number({ error: "Must be a whole number." }).int({ error: "Must be a whole number." }),
});

/**
 * `VivaWebhookEvent` in openapi/openapi.yaml. Viva sends many more fields;
 * they are allowed and ignored.
 */
const eventSchema = z.looseObject({
  EventTypeId: z.number().int(),
  EventData: z.looseObject(
    {
      TransactionId: z
        .string({ error: "Must be text." })
        .trim()
        .min(1, { error: "Must not be empty." })
        .max(64, { error: "Must be at most 64 characters." }),
      // Not .int(): a 16-digit code is beyond JavaScript's safe integers, which .int() refuses.
      OrderCode: z.union([z.number().positive().refine(Number.isInteger), z.string().regex(/^\d{1,20}$/)], {
        error: "Must be the numeric order code.",
      }),
    },
    { error: "Must be an object." },
  ),
});

/** EventData fields kept in `payment_events.payload`: no card, name, e-mail or phone. */
const KEPT_EVENT_DATA = [
  "TransactionId",
  "OrderCode",
  "StatusId",
  "Amount",
  "CurrencyCode",
  "MerchantTrns",
  "TransactionTypeId",
  "ParentId",
  "ResponseCode",
  "ResponseEventId",
  "SourceCode",
  "InsDate",
] as const;

/**
 * Reads a Viva webhook body. Transaction Payment Created (1796) and
 * Transaction Failed (1798) become notifications; any other event type is
 * acknowledged and ignored.
 *
 * Viva sends `OrderCode` as a 16-digit JSON number, larger than JavaScript's
 * safe integers, so the digits are taken from the raw body.
 */
export function parseVivaNotification(body: unknown, rawBody: string | undefined): PaymentNotification {
  const { EventTypeId } = eventTypeSchema.parse(body);
  if (EventTypeId !== VIVA_EVENT.TRANSACTION_PAYMENT_CREATED && EventTypeId !== VIVA_EVENT.TRANSACTION_FAILED) {
    return { kind: "IGNORED", eventType: String(EventTypeId) };
  }

  const event = eventSchema.parse(body);
  const data = event.EventData;
  const orderCode = rawOrderCode(rawBody) ?? String(data.OrderCode);

  const kept: Record<string, unknown> = {};
  for (const key of KEPT_EVENT_DATA) {
    if (data[key] !== undefined) kept[key] = data[key];
  }
  kept.OrderCode = orderCode;

  return {
    kind: EventTypeId === VIVA_EVENT.TRANSACTION_PAYMENT_CREATED ? "PAYMENT_CREATED" : "PAYMENT_FAILED",
    eventType: String(EventTypeId),
    transactionId: data.TransactionId,
    orderCode,
    payload: {
      EventTypeId,
      ...pick(event, ["Created", "MessageId", "CorrelationId", "RetryCount"]),
      EventData: kept,
    },
  };
}

function rawOrderCode(rawBody: string | undefined): string | null {
  if (!rawBody) return null;
  return /"OrderCode"\s*:\s*"?(\d{1,20})"?/.exec(rawBody)?.[1] ?? null;
}

function pick(source: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));
}
