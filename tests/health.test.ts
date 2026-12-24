import { describe, expect, it, vi } from 'vitest'
import app from '../src/index'

type Service = 'd1' | 'kv' | 'r2'

function mockEnv(fail?: Service): Env {
  return {
    DB: {
      prepare: vi.fn(() => ({
        first: vi.fn(async () => {
          if (fail === 'd1') throw new Error('d1 down')
          return { ok: 1 }
        }),
      })),
    },
    KV: {
      get: vi.fn(async () => {
        if (fail === 'kv') throw new Error('kv down')
        return null
      }),
    },
    MEDIA: {
      head: vi.fn(async () => {
        if (fail === 'r2') throw new Error('r2 down')
        return null
      }),
    },
  } as unknown as Env
}

async function getHealth(env: Env) {
  const res = await app.fetch(new Request('http://localhost/health'), env)
  return { res, body: await res.json() }
}

describe('GET /health', () => {
  it('returns 200 ok when all bindings respond', async () => {
    const { res, body } = await getHealth(mockEnv())

    expect(res.status).toBe(200)
    expect(body.status).toBe('ok')
    expect(body.checks).toEqual({ d1: 'ok', kv: 'ok', r2: 'ok' })
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false)
  })

  it.each(['d1', 'kv', 'r2'] as Service[])(
    'returns 503 error when %s is unavailable',
    async (service) => {
      const { res, body } = await getHealth(mockEnv(service))

      expect(res.status).toBe(503)
      expect(body.status).toBe('error')
      expect(body.checks).toEqual({
        d1: service === 'd1' ? 'error' : 'ok',
        kv: service === 'kv' ? 'error' : 'ok',
        r2: service === 'r2' ? 'error' : 'ok',
      })
    },
  )
})
