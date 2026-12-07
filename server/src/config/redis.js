import { env } from './env.js';
import { logger } from './logger.js';
import { LRUCache, SingleFlight } from '../utils/dsaSearch.js';

// Bounded O(1) LRU cache with TTL expiry + single-flight read coalescing
const memoryCache = new LRUCache(500);
const singleFlight = new SingleFlight();

export const cacheStore = {
  enabled: env.REDIS_ENABLED,

  async get(key) {
    return memoryCache.get(key);
  },

  async set(key, value, ttlSeconds = 60) {
    memoryCache.set(key, value, ttlSeconds);
  },

  async del(key) {
    memoryCache.delete(key);
  },

  async clearPrefix(prefix) {
    memoryCache.clearPrefix(prefix);
  },

  async coalesce(key, ttlSeconds, loaderFn) {
    const cached = memoryCache.get(key);
    if (cached !== null) return cached;
    return singleFlight.run(key, async () => {
      const again = memoryCache.get(key);
      if (again !== null) return again;
      const fresh = await loaderFn();
      if (fresh !== undefined && fresh !== null) {
        memoryCache.set(key, fresh, ttlSeconds);
      }
      return fresh;
    });
  }
};

export async function initCache() {
  if (env.REDIS_ENABLED) {
    logger.info('Redis flag enabled; using cache abstraction', { url: env.REDIS_URL });
  }
}
