import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { clientContextOf, type ClientContext } from './client-context.js';

/** The request's client: its headers and cookies, internet address and Device. */
export const CurrentClient = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ClientContext =>
    clientContextOf(context.switchToHttp().getRequest<Request>()),
);
