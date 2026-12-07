# Adhritverse AI v3.0

Production-oriented WhatsApp Web QR Automation, Groq AI, Hybrid RAG, and Intelligent CRM platform for Adhritverse Technologies.

## Architecture

- `apps/web` — Next.js App Router Admin Dashboard (Tailwind CSS, Lucide React, Socket.IO Client)
- `apps/server` — Express + TypeScript + Socket.IO + Mongoose + Baileys + Groq SDK + Qdrant
- `packages/types` — Shared TypeScript enums and interfaces
- `packages/shared` — Shared Zod validation schemas and system prompts
- `infrastructure/` — Docker, Nginx, and deployment configs

## Quick Start

1. Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `GROQ_API_KEY`, `JWT_SECRET`, and `ENCRYPTION_KEY`.
2. Build shared packages:
   ```bash
   npm run build --workspace=packages/types && npm run build --workspace=packages/shared
   ```
3. Start backend and frontend:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` and sign in with the seeded admin account (`admin@adhritverse.com` / `Admin@123456`, change immediately after login).

## Production Deployment

- **Frontend**: Deploy `apps/web` to Vercel with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` pointing to your backend domain.
- **Backend**: Run `docker compose up -d` on a persistent VPS behind Nginx + Certbot HTTPS. Persist `whatsapp_sessions` volume and back up MongoDB Atlas, Qdrant, and `whatsapp_sessions` regularly.
# Whatsapp-automation
