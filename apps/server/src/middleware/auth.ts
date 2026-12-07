import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { UserRole } from '@adhritverse/types';
import { env } from '../config/env';
import { UserModel } from '../modules/auth/user.model';
import { sendError } from '../utils/apiResponse';

const jwtClaimsSchema = z.object({
  userId: z.string().min(1),
  email: z.string().email(),
  role: z.nativeEnum(UserRole),
  tenantId: z.string().min(1),
});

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

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;

  if (!token) {
    sendError(res, 'UNAUTHORIZED', 'Authentication required', 401);
    return;
  }

  try {
    const raw = jwt.verify(token, env.JWT_SECRET);
    const parsed = jwtClaimsSchema.safeParse(raw);
    if (!parsed.success) {
      sendError(res, 'INVALID_TOKEN', 'Malformed token claims', 401);
      return;
    }

    const user = await UserModel.findById(parsed.data.userId).select('isActive role tenantId email');
    if (!user) {
      sendError(res, 'UNAUTHORIZED', 'User account not found', 401);
      return;
    }
    if (!user.isActive) {
      sendError(res, 'FORBIDDEN', 'User account is disabled', 403);
      return;
    }
    if (user.tenantId !== parsed.data.tenantId) {
      sendError(res, 'FORBIDDEN', 'Tenant mismatch', 403);
      return;
    }

    req.user = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    };
    next();
  } catch {
    sendError(res, 'INVALID_TOKEN', 'Invalid or expired token', 401);
  }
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
