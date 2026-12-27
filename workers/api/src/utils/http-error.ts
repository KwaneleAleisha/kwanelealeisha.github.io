import type { ApiErrorDetail, ErrorCode } from '../types/api';

export interface HttpErrorOptions {
  readonly status: number;
  readonly code: ErrorCode;
  readonly message: string;
  readonly details?: readonly ApiErrorDetail[];
  readonly expose?: boolean;
  readonly headers?: HeadersInit;
  readonly cause?: unknown;
}

export class HttpError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly publicMessage: string;
  public readonly details?: readonly ApiErrorDetail[];
  public readonly expose: boolean;
  public readonly headers?: HeadersInit;

  public constructor(options: HttpErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'HttpError';
    this.status = options.status;
    this.code = options.code;
    this.publicMessage = options.message;
    this.expose = options.expose ?? options.status < 500;
    if (options.details !== undefined) {
      this.details = options.details;
    }
    if (options.headers !== undefined) {
      this.headers = options.headers;
    }
  }

  public static badRequest(
    message = 'The supplied request is invalid.',
    details?: readonly ApiErrorDetail[],
  ): HttpError {
    return new HttpError({
      status: 400,
      code: 'BAD_REQUEST',
      message,
      ...(details !== undefined ? { details } : {}),
    });
  }

  public static forbidden(
    message = 'You do not have permission to perform this action.',
    code: ErrorCode = 'FORBIDDEN',
  ): HttpError {
    return new HttpError({
      status: 403,
      code,
      message,
    });
  }

  public static unauthorized(
    message = 'Authentication is required.',
  ): HttpError {
    return new HttpError({
      status: 401,
      code: 'UNAUTHORIZED',
      message,
    });
  }

  public static notFound(
    message = 'The requested resource was not found.',
  ): HttpError {
    return new HttpError({
      status: 404,
      code: 'NOT_FOUND',
      message,
    });
  }

  public static conflict(
    message = 'The request conflicts with the current resource state.',
  ): HttpError {
    return new HttpError({
      status: 409,
      code: 'CONFLICT',
      message,
    });
  }

  public static methodNotAllowed(allowedMethods: readonly string[]): HttpError {
    return new HttpError({
      status: 405,
      code: 'METHOD_NOT_ALLOWED',
      message: 'The requested HTTP method is not allowed for this resource.',
      headers: {
        Allow: allowedMethods.join(', '),
      },
    });
  }

  public static serviceUnavailable(
    message = 'The service is temporarily unavailable.',
    cause?: unknown,
  ): HttpError {
    return new HttpError({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message,
      expose: true,
      cause,
    });
  }

  public static internal(cause?: unknown): HttpError {
    return new HttpError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      expose: false,
      cause,
    });
  }
}
