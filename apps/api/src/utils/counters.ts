import type Redis from "ioredis";

/**
 * A fixed-window counter, used by the per-identity rate limiter.
 *
 * Redis when a URL is configured (so more than one API node shares the
 * window), otherwise an in-process map — correct for a single node and for
 * tests, and `readiness` reports which one is live so this can never be a
 * silent downgrade in production.
 */
export interface CounterStore {
  readonly kind: "redis" | "memory";
  /** Increment the key's window and return the new count. */
  hit(key: string, windowSeconds: number): Promise<number>;
  reset(): Promise<void>;
  close(): Promise<void>;
}

export function memoryCounters(): CounterStore {
  const windows = new Map<string, { count: number; expiresAt: number }>();

  return {
    kind: "memory",
    async hit(key, windowSeconds) {
      const now = Date.now();
      const current = windows.get(key);
      if (!current || current.expiresAt <= now) {
        windows.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
        return 1;
      }
      current.count += 1;
      return current.count;
    },
    async reset() {
      windows.clear();
    },
    async close() {
      windows.clear();
    },
  };
}

export function redisCounters(redis: Redis): CounterStore {
  return {
    kind: "redis",
    async hit(key, windowSeconds) {
      const results = await redis
        .multi()
        .incr(key)
        .expire(key, windowSeconds, "NX")
        .exec();
      const count = results?.[0]?.[1];
      return typeof count === "number" ? count : Number(count ?? 1);
    },
    async reset() {
      // Deliberately not implemented against a shared Redis: tests use memory.
    },
    async close() {
      await redis.quit();
    },
  };
}
