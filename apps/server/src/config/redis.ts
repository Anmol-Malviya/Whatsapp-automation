import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

let redisClient: Redis | null = null;
let redisReady = false;

export function getRedisClient(): Redis {
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      retryStrategy(times) {
        if (times > 5) {
          logger.warn('Redis retry limit reached; operating in degraded mode');
          return null;
        }
        return Math.min(times * 500, 3000);
      },
    });

    redisClient.on('ready', () => {
      redisReady = true;
      logger.info('Connected to Redis');
    });

    redisClient.on('error', (err) => {
      redisReady = false;
      logger.warn({ err: err.message }, 'Redis connection error');
    });

    redisClient.on('close', () => {
      redisReady = false;
    });
  }
  return redisClient;
}

export function isRedisReady(): boolean {
  return redisReady;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    redisReady = false;
  }
}
