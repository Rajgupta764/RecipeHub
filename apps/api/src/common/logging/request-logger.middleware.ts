import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
  res.setHeader('x-request-id', requestId);
  const startedAt = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startedAt;
    logger.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms requestId=${requestId}`,
    );
  });

  next();
}
