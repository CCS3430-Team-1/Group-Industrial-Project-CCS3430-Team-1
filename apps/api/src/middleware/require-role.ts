import type { RequestHandler } from "express";
import { forbidden, unauthorized } from "../http/errors.js";
import { isRole, type Role } from "../modules/auth/roles.js";
import { SESSION_COOKIE, verifySession } from "../modules/auth/session.js";
import type { UserStore } from "../modules/auth/user-store.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireRole` once the session is valid. */
      user?: AuthenticatedUser;
    }
  }
}

export type RequireRole = (allowed: readonly Role[]) => RequestHandler;

/**
 * Builds the guard for protected endpoints. `requireRole(["MANAGER"])` answers
 * 401 without a valid session and 403 when the user's role is not in the list.
 *
 * The user is re-read on every request, so a deactivated account or a changed
 * role takes effect at once instead of when the 8-hour token expires.
 */
export function createRequireRole(deps: { users: UserStore; jwtSecret: string }): RequireRole {
  return (allowed) => async (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    const claims = typeof token === "string" ? verifySession(token, deps.jwtSecret) : null;
    if (!claims) throw unauthorized();

    const user = await deps.users.findById(claims.userId);
    if (!user || !user.active || !isRole(user.role)) throw unauthorized();

    req.user = { id: user.id, email: user.email, role: user.role };
    if (!allowed.includes(user.role)) throw forbidden();
    next();
  };
}
