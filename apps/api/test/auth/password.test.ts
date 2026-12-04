import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../src/modules/auth/password.js";

describe("password hashing", () => {
  it("stores an argon2id hash, never the password itself", async () => {
    const hash = await hashPassword("s3cret-Password");
    expect(hash).not.toContain("s3cret-Password");
    expect(hash.startsWith("$argon2id$")).toBe(true);
  });

  it("salts each hash, so the same password gives different hashes", async () => {
    const [a, b] = await Promise.all([hashPassword("same"), hashPassword("same")]);
    expect(a).not.toBe(b);
  });

  it("accepts the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("s3cret-Password");
    expect(await verifyPassword(hash, "s3cret-Password")).toBe(true);
    expect(await verifyPassword(hash, "s3cret-password")).toBe(false);
  });

  it("treats a malformed or plain-text stored value as no match", async () => {
    expect(await verifyPassword("not-a-hash", "not-a-hash")).toBe(false);
    expect(await verifyPassword("", "")).toBe(false);
  });
});
