import type { CookieOptions } from "express";
import jwt from "jsonwebtoken";
import { isRole, type Role } from "./roles.js";

export const SESSION_COOKIE = "wl_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

const ALGORITHM = "HS256";
const ISSUER = "welead-api";
const AUDIENCE = "welead-staff";

export interface SessionClaims {
  userId: string;
  role: Role;
}

export function signSession(claims: SessionClaims, secret: string): string {
  return jwt.sign({ role: claims.role }, secret, {
    algorithm: ALGORITHM,
    subject: claims.userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: SESSION_TTL_SECONDS,
  });
}

/** Returns the claims of a valid, unexpired token signed with `secret`, otherwise null. */
export function verifySession(token: string, secret: string): SessionClaims | null {
  try {
    const payload = jwt.verify(token, secret, {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload === "string" || typeof payload.sub !== "string" || !isRole(payload.role)) {
      return null;
    }
    return { userId: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

/** `wl_session=<jwt>; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=28800` */
export function sessionCookieOptions(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/api",
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}
