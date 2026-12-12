import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

/** Error codes for requests the service refuses. Listed in the API contract. */
export const REQUEST_ERROR_CODES = [
  'bad_request',
  'unauthenticated',
  'forbidden',
  'mfa_required',
  'not_found',
  'rate_limited',
  'internal',
  'reauthentication_required',
  'open_orders',
  'staff_account',
  'already_applied',
  'not_allowed',
  'payment_unavailable',
  'invalid_flow',
  'terminal_state',
  'actor_not_permitted',
  'stale_version',
  'store_unavailable',
  'out_of_delivery_area',
  'item_unavailable',
  'quote_expired',
  'address_incomplete',
  'idempotency_key_reused',
  'payment_not_confirmed',
] as const;
export type RequestErrorCode = (typeof REQUEST_ERROR_CODES)[number];

/** An error with a contract code, for the filter below to send. */
export class ApiError extends HttpException {
  constructor(
    readonly code: RequestErrorCode,
    status: HttpStatus,
    /** For a form that was refused: the names of the fields that are wrong. */
    readonly fields?: readonly string[],
  ) {
    super({ code }, status);
  }
}

const CODE_BY_STATUS: Partial<Record<number, RequestErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'bad_request',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'bad_request',
  [HttpStatus.UNAUTHORIZED]: 'unauthenticated',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'not_found',
  [HttpStatus.TOO_MANY_REQUESTS]: 'rate_limited',
};

/**
 * Every error leaves as `{ code }` and nothing else: no messages, stack
 * traces, SQL or library names reach the client. Unexpected errors are
 * logged here, server-side, and answered with a bare 500.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof ApiError) {
      response
        .status(exception.getStatus())
        .json(
          exception.fields
            ? { code: exception.code, fields: exception.fields }
            : { code: exception.code },
        );
      return;
    }
    // Body-parser errors (malformed or oversized JSON) carry a status of 4xx.
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : statusOf(exception);
    const code =
      status < 500 ? (CODE_BY_STATUS[status] ?? 'bad_request') : 'internal';
    if (code === 'internal') {
      this.logger.error(
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : 'Non-error thrown',
      );
    }
    response.status(code === 'internal' ? 500 : status).json({ code });
  }
}

function statusOf(exception: unknown): number {
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : 500;
}
