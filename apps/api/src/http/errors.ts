import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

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

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, "NOT_FOUND", "Not found."));
};

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  if (err instanceof ZodError) {
    return new ApiError(
      400,
      "VALIDATION_ERROR",
      "The request is invalid.",
      err.issues.map((issue) => ({
        ...(issue.path.length ? { field: issue.path.join(".") } : {}),
        message: issue.message,
      })),
    );
  }

  // Errors raised by express.json().
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.parse.failed") {
    return new ApiError(400, "VALIDATION_ERROR", "The request is invalid.", [
      { message: "Body must be valid JSON." },
    ]);
  }
  if (type === "entity.too.large") {
    return new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }

  console.error(err);
  return new ApiError(500, "INTERNAL_ERROR", "Something went wrong.");
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const { status, code, message, details } = toApiError(err);
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });
};
