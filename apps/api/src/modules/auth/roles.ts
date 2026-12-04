export const ROLES = ["MANAGER", "REPORTER"] as const;

export type Role = (typeof ROLES)[number];

/** Any logged-in staff member. */
export const STAFF_ROLES: readonly Role[] = ROLES;
/** Admin endpoints (donor data, content editing). */
export const MANAGER_ONLY: readonly Role[] = ["MANAGER"];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
