import { Response } from 'express';
import { ApiResponse } from '@adhritverse/types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: ApiResponse['meta']
): Response {
  const body: ApiResponse<T> = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  code: string,
  message: string,
  statusCode = 400,
  details?: unknown
): Response {
  const body: ApiResponse = {
    success: false,
    error: { code, message, details },
  };
  return res.status(statusCode).json(body);
}
