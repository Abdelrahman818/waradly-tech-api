import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const status: number =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const responseBody = this.isRecord(exceptionResponse)
      ? exceptionResponse
      : undefined;
    const validationMessages = Array.isArray(responseBody?.message)
      ? responseBody.message.filter(
          (message): message is string => typeof message === 'string',
        )
      : [];
    const message =
      status === 503 && typeof responseBody?.message === 'string'
        ? responseBody.message
        : status >= 500
          ? 'Internal server error'
          : validationMessages.length > 0
            ? 'Validation failed'
            : typeof responseBody?.message === 'string'
              ? responseBody.message
              : typeof exceptionResponse === 'string'
                ? exceptionResponse
                : 'Request failed';

    if (status >= 500) {
      this.logger.error(
        'Unhandled API exception',
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      success: false,
      message,
      error: {
        code: this.getErrorCode(status, validationMessages.length > 0),
        details: validationMessages,
      },
    });
  }

  private getErrorCode(status: number, isValidationError: boolean): string {
    if (isValidationError) {
      return 'VALIDATION_ERROR';
    }

    switch (status) {
      case 400:
        return 'BAD_REQUEST';
      case 401:
        return 'UNAUTHORIZED';
      case 403:
        return 'FORBIDDEN';
      case 404:
        return 'NOT_FOUND';
      case 409:
        return 'CONFLICT';
      case 422:
        return 'UNPROCESSABLE_ENTITY';
      case 429:
        return 'RATE_LIMITED';
      case 503:
        return 'SERVICE_UNAVAILABLE';
      default:
        return status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_FAILED';
    }
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
