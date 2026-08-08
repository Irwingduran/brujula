import { Redis } from "@upstash/redis"

/**
 * Cliente Upstash Redis, en singleton igual que `lib/prisma.ts`.
 *
 * Usado por:
 * - `lib/rate-limit.ts` — control de tasa (DATA-011, DEC-019).
 *
 * Si las variables de entorno no están configuradas, `redis` queda en
 * `null` y los consumidores deben degradar sin bloquear la funcionalidad
 * principal (nunca bloquear un diagnóstico porque Redis no responde).
 */

const globalForRedis = globalThis as unknown as {
  redis: Redis | null | undefined
}

function createRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    console.warn("UPSTASH_REDIS_REST_URL o UPSTASH_REDIS_REST_TOKEN no configuradas; rate limiting deshabilitado")
    return null
  }

  return new Redis({ url, token })
}

export const redis = globalForRedis.redis ?? createRedisClient()

if (process.env.NODE_ENV !== "production") globalForRedis.redis = redis
