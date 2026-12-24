import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { requestLogger } from './request-logger.middleware.js';

function harness(incoming?: string) {
  const headers = new Map<string, string>();
  const emitter = new EventEmitter();
  const req = {
    method: 'GET',
    originalUrl: '/api/v1/health',
    header: (name: string) => (name === 'x-request-id' ? incoming : undefined),
  } as unknown as Request;
  const res = {
    statusCode: 200,
    setHeader: (name: string, value: string) => headers.set(name, value),
    on: emitter.on.bind(emitter),
  } as unknown as Response;
  let called = false;
  const next: NextFunction = () => {
    called = true;
  };
  return { req, res, next, headers, emitter, wasCalled: () => called };
}

describe('requestLogger middleware', () => {
  it('echoes a valid incoming request id and calls next', () => {
    const { req, res, next, headers, wasCalled } = harness('client-req-123');
    requestLogger(req, res, next);
    expect(wasCalled()).toBe(true);
    expect(headers.get('x-request-id')).toBe('client-req-123');
  });

  it('replaces unsafe or missing request ids with a generated uuid', () => {
    const { req, res, next, headers } = harness('bad id with spaces');
    requestLogger(req, res, next);
    expect(headers.get('x-request-id')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });
});
