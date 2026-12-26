import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { unauthorized } from "../../http/errors.js";
import type { RequireRole } from "../../middleware/require-role.js";
import { verifyAgainstDummy, verifyPassword } from "./password.js";
import { isRole, STAFF_ROLES } from "./roles.js";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "./session.js";
import type { UserStore } from "./user-store.js";

// Matches LoginRequest in openapi.yaml.
const LoginRequest = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

export interface AuthRoutesDeps {
  users: UserStore;
  requireRole: RequireRole;
  jwtSecret: string;
  cookieSecure: boolean;
  /** Middleware run before the login handler (the login rate limiters). */
  loginRateLimit: RequestHandler[];
}

const WRONG_CREDENTIALS = "Wrong e-mail or password.";

/** Enough to spot password guessing. No e-mail: people type passwords into that field by mistake. */
function logRefusedLogin(ip: string | undefined): void {
  console.warn(`Staff login refused from ${ip ?? "unknown"}.`);
}

/** `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`. */
export function authRoutes(deps: AuthRoutesDeps): Router {
  const router = Router();
  const cookieOptions = sessionCookieOptions(deps.cookieSecure);

  router.post("/login", ...deps.loginRateLimit, async (req, res) => {
    const { email, password } = LoginRequest.parse(req.body);

    const user = await deps.users.findByEmail(email);
    if (!user || !user.active || !isRole(user.role)) {
      // Same work and same answer as a wrong password: no hint about which e-mails exist.
      await verifyAgainstDummy(password);
      logRefusedLogin(req.ip);
      throw unauthorized(WRONG_CREDENTIALS);
    }
    if (!(await verifyPassword(user.passwordHash, password))) {
      logRefusedLogin(req.ip);
      throw unauthorized(WRONG_CREDENTIALS);
    }

    await deps.users.recordLogin(user.id, new Date());
    const token = signSession({ userId: user.id, role: user.role }, deps.jwtSecret);
    res.cookie(SESSION_COOKIE, token, cookieOptions);
    res.json({ id: user.id, email: user.email, role: user.role });
  });

  router.post("/logout", deps.requireRole(STAFF_ROLES), (_req, res) => {
    const { maxAge: _maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie(SESSION_COOKIE, clearOptions);
    res.status(204).end();
  });

  router.get("/me", deps.requireRole(STAFF_ROLES), (req, res) => {
    res.json(req.user);
  });

  return router;
}
