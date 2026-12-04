import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError, type core } from "zod";

/** One entry of `error.details` in the contract's Error schema. */
export interface ErrorDetail {
  field?: string;
  message: string;
}

/**
 * An error that maps directly to an HTTP response in the contract's
 * `{ error: { code, message, details } }` shape.
 */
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

export const notFoundError = (message = "Not found.") =>
  new ApiError(404, "NOT_FOUND", message);

export function validationError(details: ErrorDetail[]): ApiError {
  return new ApiError(400, "VALIDATION_ERROR", "The request is invalid.", details);
}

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

/** Catch-all middleware for routes that do not exist. */
export const notFound: RequestHandler = (_req, _res, next) => {
  next(notFoundError());
};

interface BodyParserError extends Error {
  type?: string;
  status?: number;
}

/** Final Express error handler: every error leaves the API in the contract shape. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    apiError = validationError(zodIssuesToDetails(err.issues));
  } else if ((err as BodyParserError)?.type === "entity.parse.failed") {
    apiError = validationError([{ message: "The request body is not valid JSON." }]);
  } else if ((err as BodyParserError)?.type === "entity.too.large") {
    apiError = new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  } else {
    // Unexpected: log it, but never send internals to the client.
    console.error(err);
    apiError = new ApiError(500, "INTERNAL_ERROR", "Something went wrong.");
  }

  const { status, code, message, details } = apiError;
  if (status >= 500 && err instanceof ApiError) {
    console.error(`[${code}] ${message}`, err.cause ?? "");
  }

  res.status(status).json({
    error: details && details.length > 0 ? { code, message, details } : { code, message },
  });
};
