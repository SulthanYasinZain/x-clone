import { beforeEach, describe, expect, it, vi } from 'vitest'
import app from '../src/index'
import { makeFakeEnv } from './fakeEnv'

let ctx: ReturnType<typeof makeFakeEnv>

beforeEach(() => {
  ctx = makeFakeEnv()
})

interface RawInit {
  method?: string
  headers?: Record<string, string>
  body?: string
  absolute?: string
}

async function raw(path: string, init: RawInit = {}): Promise<Response> {
  return app.fetch(
    new Request(init.absolute ?? `http://localhost${path}`, {
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body,
    }),
    ctx.env,
  )
}

function loginAttempt(ip: string): Promise<Response> {
  return raw('/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'CF-Connecting-IP': ip,
    },
    body: 'username=nobody&password=wrongpassword',
  })
}

describe('security headers', () => {
  it('sets CSP and hardening headers on responses', async () => {
    const res = await raw('/')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(res.headers.get('content-security-policy')).toContain('https://unpkg.com')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('referrer-policy')).toContain('strict-origin-when-cross-origin')
    expect(res.headers.get('permissions-policy')).toContain('camera=()')
  })

  it('only sends HSTS over https', async () => {
    const httpRes = await raw('/health')
    expect(httpRes.headers.get('strict-transport-security')).toBeNull()

    const httpsRes = await raw('/health', { absolute: 'https://localhost/health' })
    expect(httpsRes.headers.get('strict-transport-security')).toContain('max-age=63072000')
  })
})

describe('request logging', () => {
  it('logs one structured JSON line per request', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await raw('/health')
      expect(spy).toHaveBeenCalled()
      const entry = JSON.parse(String(spy.mock.calls[0][0]))
      expect(entry.msg).toBe('request')
      expect(entry.method).toBe('GET')
      expect(entry.path).toBe('/health')
      expect(entry.status).toBe(200)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('rate limiting', () => {
  it('returns 429 after 5 login attempts from one IP', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await loginAttempt('1.2.3.4')
      expect(res.status).toBe(401)
    }
    const limited = await loginAttempt('1.2.3.4')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).not.toBeNull()
    expect(await limited.text()).toContain('Too many requests')
  })

  it('does not limit a different IP', async () => {
    for (let i = 0; i < 6; i++) await loginAttempt('1.2.3.4')
    const other = await loginAttempt('5.6.7.8')
    expect(other.status).toBe(401)
  })

  it('resets the counter after the window expires', async () => {
    ctx.kvStore.set('rl:login:9.9.9.9', JSON.stringify({ count: 99, expiresAt: Date.now() - 1000 }))
    const res = await loginAttempt('9.9.9.9')
    expect(res.status).toBe(401)
  })
})