import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  MONGODB_URI: isTestEnv
    ? z.string().default('mongodb://localhost:27017/adhritverse_test')
    : z.string().min(1, 'MONGODB_URI is required'),
  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  GROQ_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.3),
  GROQ_MAX_TOKENS: z.coerce.number().default(1024),
  EMBEDDING_PROVIDER: z.string().default('openai'),
  EMBEDDING_API_KEY: z.string().default(''),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_DIMENSIONS: z.coerce.number().default(1536),
  QDRANT_URL: z.string().default('http://localhost:6333'),
  QDRANT_API_KEY: z.string().default(''),
  QDRANT_COLLECTION: z.string().default('adhritverse_knowledge'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().default('adhritverse-dev-jwt-secret-change-in-production'),
  ENCRYPTION_KEY: z.string().default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  WHATSAPP_SESSION_PATH: z.string().default('./whatsapp_sessions'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production') {
  if (env.JWT_SECRET.includes('dev-jwt-secret') || env.JWT_SECRET.length < 32) {
    console.error('FATAL: Insecure JWT_SECRET in production');
    process.exit(1);
  }
  if (env.ENCRYPTION_KEY.startsWith('0123456789abcdef') || env.ENCRYPTION_KEY.length < 32) {
    console.error('FATAL: Insecure ENCRYPTION_KEY in production');
    process.exit(1);
  }
}
