import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifyPassword } from "../../src/modules/auth/password.js";
import { deactivateStaffAccount, setStaffAccount } from "../../src/modules/auth/staff-accounts.js";
import { createPrismaUserStore } from "../../src/modules/auth/user-store.js";
import { startTestDatabase, type TestDatabase } from "../helpers/pglite.js";

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.reset();
});

describe("setStaffAccount", () => {
  it("creates an account with a random password that works", async () => {
    const account = await setStaffAccount(db.prisma, " Manager@WeLead.org ", "MANAGER");

    expect(account).toMatchObject({ email: "manager@welead.org", created: true });
    expect(account.password).toMatch(/^[\w-]{24}$/);
    const user = await db.prisma.user.findFirstOrThrow();
    expect(user).toMatchObject({ email: "manager@welead.org", role: "MANAGER", active: true });
    expect(await verifyPassword(user.passwordHash, account.password)).toBe(true);
  });

  it("gives an existing account a new password and role, and turns it on again", async () => {
    const first = await setStaffAccount(db.prisma, "ana@welead.org", "MANAGER");
    await deactivateStaffAccount(db.prisma, "ana@welead.org");

    const second = await setStaffAccount(db.prisma, "ANA@welead.org", "REPORTER");

    expect(second.created).toBe(false);
    const users = await db.prisma.user.findMany();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ role: "REPORTER", active: true });
    expect(await verifyPassword(users[0]!.passwordHash, first.password)).toBe(false);
    expect(await verifyPassword(users[0]!.passwordHash, second.password)).toBe(true);
  });

  it.each([
    ["not-an-address", "MANAGER"],
    ["ana@welead.org", "ADMIN"],
  ])("refuses %s as %s", async (email, role) => {
    await expect(setStaffAccount(db.prisma, email, role)).rejects.toThrow();
    expect(await db.prisma.user.count()).toBe(0);
  });
});

describe("deactivateStaffAccount", () => {
  it("turns off that account only", async () => {
    await setStaffAccount(db.prisma, "a_b@welead.org", "MANAGER");
    await setStaffAccount(db.prisma, "acb@welead.org", "MANAGER");

    expect(await deactivateStaffAccount(db.prisma, "a_b@welead.org")).toBe(true);

    const active = await db.prisma.user.findMany({ where: { active: true } });
    expect(active.map((u) => u.email)).toEqual(["acb@welead.org"]);
    expect(await deactivateStaffAccount(db.prisma, "nobody@welead.org")).toBe(false);
  });
});

describe("finding staff by e-mail", () => {
  it("ignores case but not spelling: wildcards must not find an account", async () => {
    await setStaffAccount(db.prisma, "manager@welead.org", "MANAGER");
    const store = createPrismaUserStore(db.prisma);

    expect((await store.findByEmail("MANAGER@welead.org"))?.email).toBe("manager@welead.org");
    for (const email of ["m_nager@welead.org", "_______@welead.org", "%@welead.org", "%"]) {
      expect(await store.findByEmail(email), email).toBeNull();
    }
  });
});
