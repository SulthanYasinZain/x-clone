import { beforeEach, describe, expect, it } from 'vitest'
import app from '../src/index'
import { makeFakeEnv } from './fakeEnv'

let ctx: ReturnType<typeof makeFakeEnv>

beforeEach(() => {
  ctx = makeFakeEnv()
})

interface RequestOptions {
  form?: Record<string, string>
  cookie?: string
}

async function request(path: string, options: RequestOptions = {}) {
  const headers: Record<string, string> = {}
  if (options.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    headers['HX-Request'] = 'true'
  }
  if (options.cookie) headers.Cookie = options.cookie
  const res = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: options.form ? 'POST' : 'GET',
      headers,
      body: options.form ? new URLSearchParams(options.form).toString() : undefined,
    }),
    ctx.env,
  )
  return { res, text: await res.text() }
}

function sessionCookie(res: Response): string {
  const cookie = res.headers.get('set-cookie') ?? ''
  expect(cookie).toContain('session=')
  return cookie.split(';')[0]
}

const form = (username: string, password: string) => ({ username, password })

describe('GET /', () => {
  it('shows register/login forms and loads HTMX when logged out', async () => {
    const { res, text } = await request('/')
    expect(res.status).toBe(200)
    expect(text).toContain('htmx.min.js')
    expect(text).toContain('hx-post="/register"')
    expect(text).toContain('hx-post="/login"')
  })
})

describe('register', () => {
  it('creates the user, sets a session cookie, and shows the user on /', async () => {
    const { res, text } = await request('/register', { form: form('alice', 'password123') })
    expect(res.status).toBe(200)
    expect(text).toContain('@alice')
    expect(ctx.users.get('alice')?.password_hash).not.toContain('password123')

    const { text: home } = await request('/', { cookie: sessionCookie(res) })
    expect(home).toContain('@alice')
    expect(home).toContain('action="/logout"')
  })

  it('rejects a duplicate username with 409', async () => {
    await request('/register', { form: form('alice', 'password123') })
    const { res, text } = await request('/register', { form: form('alice', 'password456') })
    expect(res.status).toBe(409)
    expect(text).toContain('already taken')
  })

  it('rejects a short password with 400', async () => {
    const { res, text } = await request('/register', { form: form('alice', 'short') })
    expect(res.status).toBe(400)
    expect(text).toContain('at least 8 characters')
  })
})

describe('login/logout', () => {
  it('rejects a wrong password with 401', async () => {
    await request('/register', { form: form('alice', 'password123') })
    const { res, text } = await request('/login', { form: form('alice', 'wrong-password') })
    expect(res.status).toBe(401)
    expect(text).toContain('Invalid username or password')
  })

  it('logs in with the correct password and logs out again', async () => {
    const registered = await request('/register', { form: form('alice', 'password123') })
    await request('/logout', { form: {}, cookie: sessionCookie(registered.res) })

    const { res, text } = await request('/login', { form: form('alice', 'password123') })
    expect(res.status).toBe(200)
    expect(text).toContain('@alice')
    const cookie = sessionCookie(res)

    const loggedOut = await request('/logout', { form: {}, cookie })
    expect(loggedOut.res.status).toBe(200)
    expect(loggedOut.text).toContain('hx-post="/register"')

    const { text: home } = await request('/', { cookie })
    expect(home).not.toContain('@alice')
  })
})