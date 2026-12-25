import { type MiddlewareHandler } from 'hono'

type HeaderContext = { req: { header: (name: string) => string | undefined } }

/** Client IP from Cloudflare's edge header, falling back to X-Forwarded-For. */
export function clientIp(c: HeaderContext): string {
  const cfIp = c.req.header('CF-Connecting-IP')
  if (cfIp) return cfIp
  const forwarded = c.req.header('X-Forwarded-For')
  if (forwarded) return forwarded.split(',')[0].trim()
  return 'unknown'
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://unpkg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/**
 * Security headers for every response.
 * The inline <style> blocks require 'unsafe-inline' for styles; scripts are
 * restricted to self + the HTMX CDN (no inline scripts).
 */
export const securityHeaders: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  c.header('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (new URL(c.req.url).protocol === 'https:') {
    c.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
  }
  await next()
}

/**
 * One structured JSON line per request on stdout. On Cloudflare Workers
 * console output lands in Workers Logs (and can be shipped via Logpush),
 * which is the centralized log store for this app. Query strings, bodies,
 * and cookies are deliberately never logged.
 */
export const requestLogger: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const start = Date.now()
  await next()
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: 'info',
      msg: 'request',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
      ip: clientIp(c),
    }),
  )
}

interface RateLimitEntry {
  count: number
  expiresAt: number
}

/**
 * Fixed-window rate limiter backed by KV (eventually consistent, so counts
 * are approximate under concurrency -- acceptable for abuse throttling).
 * Fails open if KV is unavailable so a storage outage does not take the
 * app down with it. Returns 429 with an HTMX-renderable alert fragment.
 */
export function rateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const key = `rl:${bucket}:${clientIp(c)}`
    try {
      const now = Date.now()
      let entry: RateLimitEntry = { count: 0, expiresAt: now + windowSeconds * 1000 }
      const raw = await c.env.KV.get(key)
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as RateLimitEntry
          if (typeof parsed.count === 'number' && parsed.expiresAt > now) entry = parsed
        } catch {
          // Corrupt entry: start a fresh window.
        }
      }
      entry.count++
      if (entry.count > limit) {
        c.header('Retry-After', String(Math.ceil((entry.expiresAt - now) / 1000)))
        return c.html(
          '<p class="alert" role="alert">Too many requests. Please wait a moment and try again.</p>',
          429,
        )
      }
      await c.env.KV.put(key, JSON.stringify(entry), { expirationTtl: windowSeconds })
    } catch (err) {
      console.error(
        JSON.stringify({ level: 'error', msg: 'rate_limit_error', bucket, error: String(err) }),
      )
    }
    await next()
  }
}