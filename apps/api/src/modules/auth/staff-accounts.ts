import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { hashPassword } from "./password.js";
import { ROLES } from "./roles.js";
import { createPrismaUserStore } from "./user-store.js";

/**
 * Staff accounts, managed from the command line (`npm run staff`, see
 * db/staff.ts): there is no public sign-up (ADR 0001, section 2).
 */

const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ error: "Not a valid e-mail address." }));
const roleSchema = z.enum(ROLES, { error: `The role must be one of ${ROLES.join(", ")}.` });

/**
 * Creates the account, or gives an existing one this role and a new
 * password and turns it on again. The password is random, so nobody can
 * pick a weak one; it is returned once and stored only as a hash.
 */
export async function setStaffAccount(
  prisma: PrismaClient,
  emailInput: string,
  roleInput: string,
): Promise<{ email: string; password: string; created: boolean }> {
  const email = emailSchema.parse(emailInput);
  const role = roleSchema.parse(roleInput);
  const password = randomBytes(18).toString("base64url");
  const data = { role, active: true, passwordHash: await hashPassword(password) };

  const existing = await createPrismaUserStore(prisma).findByEmail(email);
  if (existing) await prisma.user.update({ where: { id: existing.id }, data });
  else await prisma.user.create({ data: { email, ...data } });
  return { email, password, created: !existing };
}

/** Turns the account off; its open sessions stop working at once. False if there is no such account. */
export async function deactivateStaffAccount(prisma: PrismaClient, emailInput: string): Promise<boolean> {
  const existing = await createPrismaUserStore(prisma).findByEmail(emailSchema.parse(emailInput));
  if (!existing) return false;
  await prisma.user.update({ where: { id: existing.id }, data: { active: false } });
  return true;
}
