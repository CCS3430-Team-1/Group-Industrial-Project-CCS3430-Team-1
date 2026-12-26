import type { AppConfig } from "../../src/config.js";
import { hashPassword } from "../../src/modules/auth/password.js";
import type { StaffUser, UserStore } from "../../src/modules/auth/user-store.js";

export const TEST_SECRET = "test-secret-that-is-at-least-32-characters";
export const PASSWORD = "Correct-Horse-9";

export const testConfig: AppConfig = {
  port: 0,
  trustProxy: 0,
  production: false,
  payments: { provider: "stub", stubCheckoutUrl: "http://localhost:5173/donation/result" },
  renewalsEnabled: false,
  donorCleanupEnabled: false,
  email: {
    smtp: { host: "localhost", port: 1025, secure: false, user: null, password: null },
    from: "WE LEAD <donations@welead.test>",
    notifyTo: "team@welead.test",
    cancelPageUrl: "http://localhost:5173/donation/cancel",
  },
  auth: { jwtSecret: TEST_SECRET, cookieSecure: true },
};

export const MANAGER_ID = "00000000-0000-4000-8000-000000000001";
export const REPORTER_ID = "00000000-0000-4000-8000-000000000002";
export const INACTIVE_ID = "00000000-0000-4000-8000-000000000003";

/** In-memory UserStore with a manager, a reporter and an inactive manager. */
export class MemoryUserStore implements UserStore {
  readonly users = new Map<string, StaffUser>();
  readonly logins: string[] = [];

  static async create(): Promise<MemoryUserStore> {
    const store = new MemoryUserStore();
    const passwordHash = await hashPassword(PASSWORD);
    for (const user of [
      { id: MANAGER_ID, email: "manager@welead.org", role: "MANAGER", active: true },
      { id: REPORTER_ID, email: "reporter@welead.org", role: "REPORTER", active: true },
      { id: INACTIVE_ID, email: "former@welead.org", role: "MANAGER", active: false },
    ]) {
      store.users.set(user.id, { ...user, passwordHash });
    }
    return store;
  }

  async findByEmail(email: string) {
    const wanted = email.toLowerCase();
    return [...this.users.values()].find((u) => u.email.toLowerCase() === wanted) ?? null;
  }

  async findById(id: string) {
    return this.users.get(id) ?? null;
  }

  async recordLogin(id: string) {
    this.logins.push(id);
  }
}
