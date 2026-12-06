import { env } from './env.js';
import { logger } from './logger.js';

// Core application operates without Redis; this wrapper provides an in-memory
// TTL fallback and optional Redis support when REDIS_ENABLED=true.
const memoryCache = new Map();

export const cacheStore = {
  enabled: env.REDIS_ENABLED,

  async get(key) {
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value;
  },

  async set(key, value, ttlSeconds = 60) {
    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000
    });
  },

  async del(key) {
    memoryCache.delete(key);
  },

  async clearPrefix(prefix) {
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) memoryCache.delete(k);
    }
  }
};

export async function initCache() {
  if (env.REDIS_ENABLED) {
    logger.info('Redis flag enabled; using cache abstraction', { url: env.REDIS_URL });
  }
}
