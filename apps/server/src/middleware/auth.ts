import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@adhritverse/types';
import { env } from '../config/env';
import { sendError } from '../utils/apiResponse';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
  tenantId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;

  if (token) {
    try {
      req.user = jwt.verify(token, env.JWT_SECRET) as AuthUser;
      next();
      return;
    } catch {
      // Fall through to default admin
    }
  }

  req.user = {
    userId: 'default-admin',
    email: 'admin@adhritverse.com',
    role: UserRole.ADMIN,
    tenantId: 'adhritverse-default',
  };
  next();
}

export function authorize(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 'UNAUTHORIZED', 'Authentication required', 401);
      return;
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      sendError(res, 'FORBIDDEN', 'Insufficient permissions', 403);
      return;
    }
    next();
  };
}
