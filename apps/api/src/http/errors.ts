import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError, type core } from "zod";

/** One entry of `error.details` in the contract's Error schema. */
export interface ErrorDetail {
  field?: string;
  message: string;
}

/** An error that maps onto the contract shape `{ "error": { "code", "message", "details" } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ApiError";
  }
}

export const unauthorized = (message = "Please log in.") =>
  new ApiError(401, "UNAUTHORIZED", message);

export const forbidden = () => new ApiError(403, "FORBIDDEN", "Your role cannot access this page.");

export const rateLimited = () =>
  new ApiError(429, "RATE_LIMITED", "Too many attempts. Try again later.");

export const notFoundError = (message = "Not found.") =>
  new ApiError(404, "NOT_FOUND", message);

export function validationError(details: ErrorDetail[]): ApiError {
  return new ApiError(400, "VALIDATION_ERROR", "The request is invalid.", details);
}

/** Catch-all middleware for routes that do not exist. */
export const notFound: RequestHandler = (_req, _res, next) => {
  next(notFoundError());
};

/** Turns zod issues into contract `details`, one entry per problem field. */
export function zodIssuesToDetails(issues: core.$ZodIssue[]): ErrorDetail[] {
  return issues.flatMap((issue) => {
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) => ({ field: key, message: "Unknown field." }));
    }
    const field = issue.path.map(String).join(".");
    return [field ? { field, message: issue.message } : { message: issue.message }];
  });
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  if (err instanceof ZodError) return validationError(zodIssuesToDetails(err.issues));

  // Errors raised by express.json().
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.parse.failed") {
    return validationError([{ message: "Body must be valid JSON." }]);
  }
  if (type === "entity.too.large") {
    return new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }

  // Unexpected: log it, but never send internals to the client.
  console.error(err);
  return new ApiError(500, "INTERNAL_ERROR", "Something went wrong.");
}

/** Final Express error handler: every error leaves the API in the contract shape. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const { status, code, message, details } = toApiError(err);
  if (status >= 500 && err instanceof ApiError) {
    console.error(`[${code}] ${message}`, err.cause ?? "");
  }
  res.status(status).json({ error: { code, message, ...(details?.length ? { details } : {}) } });
};
