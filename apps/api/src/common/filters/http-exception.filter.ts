import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { AuthenticationError } from '@nestjs/authentication';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const res = exception.getResponse();
      const isString = typeof res === 'string';
      const message = isString ? res : ((res as Record<string, unknown>).message ?? exception.message);
      const error = isString ? exception.name : ((res as Record<string, unknown>).error ?? exception.name);

      response.status(statusCode).json({
        statusCode,
        message,
        error,
        path: request.url,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // @nestjs/authentication errors that escaped the module's interceptor.
    if (exception instanceof AuthenticationError) {
      response.status(exception.status).json({
        statusCode: exception.status,
        message: exception.message,
        error: exception.code ?? 'Unauthorized',
        path: request.url,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Multer upload failures (file too large, unexpected stream error).
    const multerCode = (exception as { code?: string })?.code;
    if (typeof multerCode === 'string' && multerCode.startsWith('LIMIT_')) {
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message:
          multerCode === 'LIMIT_FILE_SIZE'
            ? 'File too large (max 5 MB)'
            : 'Upload failed',
        error: 'BadRequest',
        path: request.url,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      error: 'InternalServerError',
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
