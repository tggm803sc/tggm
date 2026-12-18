export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toJSON(): Record<string, unknown> {
    const body: Record<string, unknown> = { error: { code: this.code, message: this.message } };
    if (this.details !== undefined) {
      (body.error as Record<string, unknown>).details = this.details;
    }
    return body;
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, "bad_request", message, details);
export const unauthorized = (message = "Authentication required") => new HttpError(401, "unauthorized", message);
export const forbidden = (message = "Insufficient role") => new HttpError(403, "forbidden", message);
export const notFound = (message = "Not found") => new HttpError(404, "not_found", message);
export const conflict = (message: string, details?: unknown) => new HttpError(409, "conflict", message, details);
export const payloadTooLarge = (message: string) => new HttpError(413, "payload_too_large", message);
export const unavailable = (message: string, details?: unknown) => new HttpError(503, "awaiting_infrastructure", message, details);
