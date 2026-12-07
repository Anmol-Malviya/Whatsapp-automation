import { describe, it, expect, vi } from 'vitest';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../middleware/auth';

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: unknown) {
      this.body = data;
      return this;
    },
  };
  return res;
}

describe('Security Middleware', () => {
  it('rejects missing JWT with 401', () => {
    const req: any = { headers: {} };
    const res = createMockRes();
    const next = vi.fn();

    authenticate(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects invalid JWT with 401', () => {
    const req: any = { headers: { authorization: 'Bearer invalid.jwt.token' } };
    const res = createMockRes();
    const next = vi.fn();

    authenticate(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('enforces RBAC and returns 403 for insufficient role', () => {
    const req: any = {
      user: { userId: '1', email: 'agent@adhritverse.com', role: UserRole.AGENT, tenantId: 't1' },
    };
    const res = createMockRes();
    const next = vi.fn();

    authorize(UserRole.ADMIN)(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
