import { describe, expect, it } from "vitest";
import {
  donationCreateSchema,
  donationRefSchema,
  paymentReturnSchema,
} from "../src/modules/donations/donation.schema.js";
import { optInWithdrawSchema } from "../src/modules/admin/admin.schema.js";
import { newDonationRef } from "../src/modules/donations/donation.service.js";
import { newCancelToken } from "../src/modules/subscriptions/cancel-token.js";
import { subscriptionCancelSchema } from "../src/modules/subscriptions/subscription.schema.js";
import { schemaValidator, spec } from "./helpers/openapi.js";

/**
 * Keeps the API's validation in step with openapi/openapi.yaml: the zod
 * schema and the contract's DonationCreate must accept and reject the same
 * bodies, and every implemented endpoint must be in the contract.
 */

const base = { amountCents: 2000, type: "ONE_OFF", fullName: "Maria Papadopoulou", email: "maria@example.com" };

const bodies: [string, unknown][] = [
  ["minimal valid body", base],
  ["all fields", { ...base, type: "MONTHLY", newsletterOptIn: true, locale: "el" }],
  ["minimum amount", { ...base, amountCents: 500 }],
  ["maximum amount", { ...base, amountCents: 1_000_000 }],
  ["amount too low", { ...base, amountCents: 499 }],
  ["amount too high", { ...base, amountCents: 1_000_001 }],
  ["fractional amount", { ...base, amountCents: 1999.5 }],
  ["string amount", { ...base, amountCents: "2000" }],
  ["unknown type", { ...base, type: "YEARLY" }],
  ["lower-case type", { ...base, type: "monthly" }],
  ["2-character name", { ...base, fullName: "Al" }],
  ["1-character name", { ...base, fullName: "A" }],
  ["120-character name", { ...base, fullName: "A".repeat(120) }],
  ["121-character name", { ...base, fullName: "A".repeat(121) }],
  ["e-mail without @", { ...base, email: "maria.example.com" }],
  ["e-mail without domain", { ...base, email: "maria@" }],
  ["e-mail over 254 characters", { ...base, email: `${"m".repeat(64)}@${"a".repeat(186)}.com` }],
  ["opt-in not boolean", { ...base, newsletterOptIn: "true" }],
  ["unsupported locale", { ...base, locale: "de" }],
  ["extra property", { ...base, campaign: "xmas" }],
  ["missing amount", { type: "ONE_OFF", fullName: "Maria", email: "maria@example.com" }],
  ["missing type", { amountCents: 2000, fullName: "Maria", email: "maria@example.com" }],
  ["missing name", { amountCents: 2000, type: "ONE_OFF", email: "maria@example.com" }],
  ["missing e-mail", { amountCents: 2000, type: "ONE_OFF", fullName: "Maria" }],
  ["array body", [base]],
  ["null body", null],
];

describe("DonationCreate matches the contract", () => {
  const contract = schemaValidator("DonationCreate");

  it.each(bodies)("%s", (_name, body) => {
    expect(donationCreateSchema.safeParse(body).success).toBe(contract(body));
  });
});

describe("DonationRef matches the contract", () => {
  const contract = schemaValidator("DonationRef");

  it("generated refs are valid", () => {
    for (let i = 0; i < 200; i++) {
      const ref = newDonationRef();
      expect(contract(ref)).toBe(true);
      expect(donationRefSchema.safeParse(ref).success).toBe(true);
    }
  });

  it.each(["WL-SEED-0001", "d_8fK2xQ9mLp3T", "short", "has space in it", "x".repeat(33)])("%s", (ref) => {
    expect(donationRefSchema.safeParse(ref).success).toBe(contract(ref));
  });
});

describe("PaymentReturn matches the contract", () => {
  const contract = schemaValidator("PaymentReturn");
  const returns: [string, unknown][] = [
    ["success", { orderCode: "1234567890123456", result: "success" }],
    ["failure", { orderCode: "1234567890123456", result: "failure" }],
    ["10-digit code", { orderCode: "1234567890", result: "failure" }],
    ["20-digit code", { orderCode: "12345678901234567890", result: "failure" }],
    ["9-digit code", { orderCode: "123456789", result: "failure" }],
    ["21-digit code", { orderCode: "123456789012345678901", result: "failure" }],
    ["code with letters", { orderCode: "12345678901234a6", result: "failure" }],
    ["numeric code", { orderCode: 1234567890123456, result: "failure" }],
    ["unknown result", { orderCode: "1234567890123456", result: "cancel" }],
    ["missing result", { orderCode: "1234567890123456" }],
    ["missing code", { result: "failure" }],
    ["extra property", { orderCode: "1234567890123456", result: "failure", t: "x" }],
    ["null body", null],
  ];

  it.each(returns)("%s", (_name, body) => {
    expect(paymentReturnSchema.safeParse(body).success).toBe(contract(body));
  });
});

describe("SubscriptionCancel matches the contract", () => {
  const contract = schemaValidator("SubscriptionCancel");
  const bodies: [string, unknown][] = [
    ["generated token", { token: newCancelToken() }],
    ["32 characters", { token: "x".repeat(32) }],
    ["128 characters", { token: "x".repeat(128) }],
    ["31 characters", { token: "x".repeat(31) }],
    ["129 characters", { token: "x".repeat(129) }],
    ["numeric token", { token: 1 }],
    ["missing token", {}],
    ["extra property", { token: "x".repeat(43), ref: "d_x" }],
    ["null body", null],
  ];

  it.each(bodies)("%s", (_name, body) => {
    expect(subscriptionCancelSchema.safeParse(body).success).toBe(contract(body));
  });
});

describe("OptInWithdraw matches the contract", () => {
  const contract = schemaValidator("OptInWithdraw");
  const bodies: [string, unknown][] = [
    ["an e-mail", { email: "maria@example.com" }],
    ["not an e-mail", { email: "maria" }],
    ["over 254 characters", { email: `${"m".repeat(64)}@${"a".repeat(186)}.com` }],
    ["missing e-mail", {}],
    ["extra property", { email: "maria@example.com", reason: "x" }],
    ["null body", null],
  ];

  it.each(bodies)("%s", (_name, body) => {
    expect(optInWithdrawSchema.safeParse(body).success).toBe(contract(body));
  });
});

describe("implemented endpoints are in the contract", () => {
  const implemented: [path: string, method: string, statuses: string[]][] = [
    ["/admin/content", "get", ["200", "401", "403"]],
    ["/admin/content", "put", ["200", "400", "401", "403"]],
    ["/admin/donations", "get", ["200", "400", "401", "403"]],
    ["/admin/donations/export", "get", ["200", "400", "401", "403"]],
    ["/admin/opt-ins", "get", ["200", "400", "401", "403"]],
    ["/admin/opt-ins/export", "get", ["200", "401", "403"]],
    ["/admin/opt-ins/withdraw", "post", ["204", "400", "401", "403"]],
    ["/admin/subscriptions", "get", ["200", "400", "401", "403"]],
    ["/admin/subscriptions/{id}/cancel", "post", ["204", "400", "401", "403", "404"]],
    ["/content", "get", ["200", "400", "500"]],
    ["/donations", "post", ["201", "400", "429", "502"]],
    ["/donations/{ref}/status", "get", ["200", "404"]],
    ["/health", "get", ["200", "503"]],
    ["/payments/return", "post", ["200", "400", "404"]],
    ["/reports/export", "get", ["200", "400", "401", "403"]],
    ["/reports/monthly-trend", "get", ["200", "400", "401", "403"]],
    ["/reports/split", "get", ["200", "400", "401", "403"]],
    ["/reports/totals", "get", ["200", "400", "401", "403"]],
    ["/subscriptions/cancel", "post", ["200", "400", "404"]],
    ["/webhooks/viva", "get", ["200"]],
    ["/webhooks/viva", "post", ["200", "400", "500"]],
  ];

  it.each(implemented)("%s %s", (path, method, statuses) => {
    const operation = spec.paths[path]?.[method] as { responses: Record<string, unknown> } | undefined;
    expect(operation, `${method.toUpperCase()} ${path} missing from openapi.yaml`).toBeDefined();
    for (const status of statuses) {
      expect(Object.keys(operation!.responses)).toContain(status);
    }
  });
});
