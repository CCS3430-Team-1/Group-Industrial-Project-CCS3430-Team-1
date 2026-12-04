import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { parseVivaNotification } from "../src/providers/viva/viva-webhook.js";
import { vivaEventText } from "./helpers/viva-events.js";

const parse = (text: string) => parseVivaNotification(JSON.parse(text), text);

describe("parseVivaNotification", () => {
  const transactionId = "997ab1e3-e6ce-45c9-970d-4d902f27ce71";

  it("reads a Transaction Payment Created event and keeps every digit of the order code", () => {
    const text = vivaEventText(1796, transactionId, "9876543210987657");
    // JSON.parse alone would lose the last digit.
    expect(String(JSON.parse(text).EventData.OrderCode)).not.toBe("9876543210987657");

    const notification = parse(text);

    expect(notification).toEqual({
      kind: "PAYMENT_CREATED",
      eventType: "1796",
      transactionId,
      orderCode: "9876543210987657",
      payload: {
        EventTypeId: 1796,
        Created: "2026-12-04T10:00:00.000Z",
        MessageId: "m-1",
        CorrelationId: "c-1",
        EventData: {
          TransactionId: transactionId,
          OrderCode: "9876543210987657",
          StatusId: "F",
          Amount: 20,
          CurrencyCode: "978",
          MerchantTrns: "d_testref000001",
          TransactionTypeId: 5,
          ParentId: null,
        },
      },
    });
  });

  it("keeps no card, name, e-mail or phone in the stored payload", () => {
    const stored = JSON.stringify(parse(vivaEventText(1796, transactionId, "9876543210987654")));
    for (const personal of ["maria@example.com", "Maria", "414747", "+30"]) expect(stored).not.toContain(personal);
  });

  it("reads a Transaction Failed event", () => {
    expect(parse(vivaEventText(1798, transactionId, "1234567890123456"))).toMatchObject({
      kind: "PAYMENT_FAILED",
      eventType: "1798",
      orderCode: "1234567890123456",
    });
  });

  it("ignores other event types", () => {
    expect(parse(JSON.stringify({ EventTypeId: 1797, EventData: {} }))).toEqual({ kind: "IGNORED", eventType: "1797" });
  });

  it("accepts an order code without the raw text", () => {
    expect(parseVivaNotification({ EventTypeId: 1796, EventData: { TransactionId: transactionId, OrderCode: 1234567890123 } }, undefined))
      .toMatchObject({ orderCode: "1234567890123" });
  });

  it.each([
    ["no body", undefined],
    ["no event type", { EventData: { TransactionId: transactionId, OrderCode: 1 } }],
    ["event type as text", { EventTypeId: "1796", EventData: { TransactionId: transactionId, OrderCode: 1 } }],
    ["no event data", { EventTypeId: 1796 }],
    ["no transaction id", { EventTypeId: 1796, EventData: { OrderCode: 1234567890123456 } }],
    ["no order code", { EventTypeId: 1798, EventData: { TransactionId: transactionId } }],
    ["order code with letters", { EventTypeId: 1796, EventData: { TransactionId: transactionId, OrderCode: "12ab" } }],
  ])("rejects %s", (_name, body) => {
    expect(() => parseVivaNotification(body, undefined)).toThrow(ZodError);
  });
});
