/** Staff roles matching `components.schemas.Role` in `openapi/openapi.yaml`. */
export const ROLES = ["MANAGER", "REPORTER"] as const;

export type Role = (typeof ROLES)[number];

/** Routes accessible only by managers (`x-roles: [MANAGER]`). */
export const MANAGER_ONLY: readonly Role[] = ["MANAGER"];

/** Routes accessible by any authenticated staff member (`x-roles: [MANAGER, REPORTER]`). */
export const STAFF_ROLES: readonly Role[] = ROLES;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function formatRoleLabel(role: Role): string {
  return role === "MANAGER" ? "Manager" : "Reporter";
}

/** Every admin portal path in one place. */
export const paths = {
  home: "/",
  login: "/login",
  donations: "/donations",
  subscriptions: "/monthly",
  optIns: "/opt-ins",
  content: "/content",
  reports: "/reports",
} as const;

export interface AdminNavItem {
  path: string;
  label: string;
  allowedRoles: readonly Role[];
}

/** Sidebar navigation items; filtered by the signed-in user's role. */
export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { path: paths.donations, label: "Donations", allowedRoles: MANAGER_ONLY },
  { path: paths.subscriptions, label: "Monthly", allowedRoles: MANAGER_ONLY },
  { path: paths.optIns, label: "Opt-ins", allowedRoles: MANAGER_ONLY },
  { path: paths.content, label: "Content", allowedRoles: MANAGER_ONLY },
  { path: paths.reports, label: "Reports", allowedRoles: STAFF_ROLES },
];

const ROUTE_ROLES: Readonly<Record<string, readonly Role[]>> = {
  [paths.donations]: MANAGER_ONLY,
  [paths.subscriptions]: MANAGER_ONLY,
  [paths.optIns]: MANAGER_ONLY,
  [paths.content]: MANAGER_ONLY,
  [paths.reports]: STAFF_ROLES,
};

export function getDefaultRouteForRole(role: Role): string {
  return role === "MANAGER" ? paths.donations : paths.reports;
}

export function getAllowedNavItems(role: Role): readonly AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}

/** Checks whether a given pathname is accessible to the specified role. */
export function isPathAllowedForRole(pathname: string, role: Role): boolean {
  const normalized = pathname.split(/[?#]/)[0] ?? pathname;
  const allowedRoles = ROUTE_ROLES[normalized];
  return Boolean(allowedRoles && allowedRoles.includes(role));
}

/**
 * Picks the post-login destination: returns to `requestedPath` if it is a known
 * internal path permitted for `role`, otherwise falls back to the role's home page.
 */
export function getPostLoginDestination(role: Role, requestedPath?: string | null): string {
  if (
    requestedPath &&
    requestedPath.startsWith("/") &&
    !requestedPath.startsWith("//") &&
    requestedPath !== paths.login &&
    requestedPath !== paths.home &&
    isPathAllowedForRole(requestedPath, role)
  ) {
    return requestedPath;
  }
  return getDefaultRouteForRole(role);
}
