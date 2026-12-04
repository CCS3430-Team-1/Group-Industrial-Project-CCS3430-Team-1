import type { PrismaClient } from "@prisma/client";

export interface StaffUser {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  active: boolean;
}

/** Data access for staff users. Injected so the auth module can be tested without a database. */
export interface UserStore {
  /** Case-insensitive match on e-mail. */
  findByEmail(email: string): Promise<StaffUser | null>;
  findById(id: string): Promise<StaffUser | null>;
  recordLogin(id: string, at: Date): Promise<void>;
}

const staffUserFields = {
  id: true,
  email: true,
  passwordHash: true,
  role: true,
  active: true,
} as const;

export function createPrismaUserStore(prisma: PrismaClient): UserStore {
  return {
    findByEmail: (email) =>
      prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: staffUserFields,
      }),
    findById: (id) => prisma.user.findUnique({ where: { id }, select: staffUserFields }),
    async recordLogin(id, at) {
      await prisma.user.update({ where: { id }, data: { lastLoginAt: at } });
    },
  };
}
