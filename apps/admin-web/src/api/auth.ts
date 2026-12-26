import { isRole, type Role } from "../routes";

/** Staff user returned by `POST /auth/login` and `GET /auth/me` (`components.schemas.User`). */
export interface StaffUser {
  id: string;
  email: string;
  role: Role;
}

/** Request payload for `POST /auth/login` (`components.schemas.LoginRequest`). */
export interface LoginCredentials {
  email: string;
  password: string;
}

/** One entry of `error.details` in the contract's `Error` schema. */
export interface ApiErrorDetail {
  field?: string;
  message: string;
}

interface ContractErrorPayload {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

export class AuthApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: readonly ApiErrorDetail[] = [],
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

export interface AuthClient {
  getCurrentUser(signal?: AbortSignal): Promise<StaffUser | null>;
  login(credentials: LoginCredentials): Promise<StaffUser>;
  logout(): Promise<void>;
}

const DEFAULT_API_BASE_URL = "/api/v1";

export function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === "string" && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_API_BASE_URL;
}

function isStaffUser(value: unknown): value is StaffUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.email === "string" &&
    candidate.email.length > 0 &&
    isRole(candidate.role)
  );
}

function parseErrorDetails(raw: unknown): ApiErrorDetail[] {
  if (!Array.isArray(raw)) return [];
  const details: ApiErrorDetail[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry.message !== "string" || entry.message.trim().length === 0) continue;
    details.push({
      ...(typeof entry.field === "string" && entry.field.length > 0 ? { field: entry.field } : {}),
      message: entry.message,
    });
  }
  return details;
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.ceil(seconds);
  }
  const timestamp = Date.parse(headerValue);
  if (!Number.isNaN(timestamp)) {
    const diffSeconds = Math.ceil((timestamp - Date.now()) / 1000);
    return diffSeconds > 0 ? diffSeconds : undefined;
  }
  return undefined;
}

export async function parseErrorResponse(response: Response, fallbackMessage: string): Promise<AuthApiError> {
  const retryAfterSeconds = parseRetryAfter(response.headers.get("Retry-After"));
  let payload: ContractErrorPayload | null = null;
  try {
    payload = (await response.json()) as ContractErrorPayload;
  } catch {
    // Non-JSON error response; fall back to HTTP status and default message.
  }

  const code =
    typeof payload?.error?.code === "string" && payload.error.code.length > 0
      ? payload.error.code
      : `HTTP_${response.status}`;
  const message =
    typeof payload?.error?.message === "string" && payload.error.message.trim().length > 0
      ? payload.error.message
      : fallbackMessage;
  const details = parseErrorDetails(payload?.error?.details);

  return new AuthApiError(response.status, code, message, details, retryAfterSeconds);
}

export function createAuthClient(apiBaseUrl: string = resolveApiBaseUrl()): AuthClient {
  const baseUrl = apiBaseUrl.replace(/\/+$/, "");

  return {
    async getCurrentUser(signal?: AbortSignal): Promise<StaffUser | null> {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/auth/me`, {
          method: "GET",
          credentials: "include",
          headers: { Accept: "application/json" },
          signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          throw err;
        }
        throw new AuthApiError(
          0,
          "NETWORK_ERROR",
          "Unable to reach the server. Please check your connection and try again.",
        );
      }

      if (response.status === 401) {
        return null;
      }

      if (!response.ok) {
        throw await parseErrorResponse(response, "Unable to verify your session.");
      }

      const data: unknown = await response.json();
      if (!isStaffUser(data)) {
        throw new AuthApiError(500, "INVALID_RESPONSE", "Received an unexpected user response from the server.");
      }
      return data;
    },

    async login(credentials: LoginCredentials): Promise<StaffUser> {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/auth/login`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            email: credentials.email.trim(),
            password: credentials.password,
          }),
        });
      } catch {
        throw new AuthApiError(
          0,
          "NETWORK_ERROR",
          "Unable to reach the server. Please check your connection and try again.",
        );
      }

      if (!response.ok) {
        const fallback =
          response.status === 401
            ? "Wrong e-mail or password."
            : response.status === 429
              ? "Too many attempts. Try again later."
              : "Unable to sign in. Please try again.";
        throw await parseErrorResponse(response, fallback);
      }

      const data: unknown = await response.json();
      if (!isStaffUser(data)) {
        throw new AuthApiError(500, "INVALID_RESPONSE", "Received an unexpected user response from the server.");
      }
      return data;
    },

    async logout(): Promise<void> {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/auth/logout`, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
        });
      } catch {
        throw new AuthApiError(
          0,
          "NETWORK_ERROR",
          "Unable to reach the server. Please check your connection and try again.",
        );
      }

      if (response.status === 204 || response.status === 401) {
        return;
      }

      if (!response.ok) {
        throw await parseErrorResponse(response, "Unable to sign out cleanly.");
      }
    },
  };
}

export const authApi: AuthClient = createAuthClient();
