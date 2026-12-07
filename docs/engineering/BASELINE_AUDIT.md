# Baseline Security & Architecture Audit

## 1. Existing Architecture
- **Monorepo**: npm workspaces (`apps/web`, `apps/server`, `packages/types`, `packages/shared`).
- **Backend**: Express.js, TypeScript, Mongoose (MongoDB Atlas), Socket.IO, Baileys (`@whiskeysockets/baileys`), Groq SDK (`openai/gpt-oss-120b`), Qdrant + MongoDB text search hybrid RAG.
- **Frontend**: Next.js 15 App Router, Tailwind CSS, Lucide React, Socket.IO Client.

## 2. Critical Issues Identified
1. **Authentication Bypass (CRITICAL)**: `apps/server/src/middleware/auth.ts` and `apps/server/src/index.ts` (Socket.IO) currently fall back to a default admin identity when no JWT is provided.
2. **Hardcoded Bootstrap Password (HIGH)**: `apps/server/src/modules/auth/auth.service.ts` seeds `admin@adhritverse.com` with a hardcoded password.
3. **Frontend Login Gate Bypassed (HIGH)**: `apps/web/src/app/page.tsx` initializes `token` to `'direct-access'`.
4. **Mass Assignment on Generic PATCH (MEDIUM)**: `appointment.routes.ts` `PATCH /:id` passes `req.body` directly to `$set`.
5. **Process-Local Conversation Lock (LOW/SCALING)**: `orchestrator.service.ts` uses an in-memory `Set<string>` for conversation locking (safe for single-node VPS, not multi-node).

## 3. Remediation Plan
1. Restore strict JWT authentication on REST and Socket.IO endpoints.
2. Move admin bootstrap credentials to environment variables (`ADMIN_EMAIL`, `ADMIN_PASSWORD`).
3. Add login rate limiting on `/api/v1/auth/login`.
4. Restore frontend login gate in `apps/web/src/app/page.tsx`.
5. Add automated security tests for 401/403 enforcement.
