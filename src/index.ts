import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import {
  createSession,
  deleteSession,
  getSessionUser,
  hashPassword,
  verifyPassword,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  type SessionUser,
} from './auth'
import { createUser, ensureUsersTable, findUserByUsername } from './db'
import { authAreaHtml, homeHtml } from './pages'

const app = new Hono<{ Bindings: Env }>()

type AppContext = Context<{ Bindings: Env }>

async function startSession(c: AppContext, user: SessionUser): Promise<void> {
  const token = await createSession(c.env.KV, user)
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: new URL(c.req.url).protocol === 'https:',
  })
}

async function readCredentials(c: AppContext): Promise<{ username: string; password: string }> {
  const body = await c.req.parseBody()
  return {
    username: String(body.username ?? '').trim(),
    password: String(body.password ?? ''),
  }
}

app.get('/', async (c) => {
  const user = await getSessionUser(c.env.KV, getCookie(c, SESSION_COOKIE))
  return c.html(homeHtml(user))
})

app.post('/register', async (c) => {
  const { username, password } = await readCredentials(c)
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return c.html(authAreaHtml(null, 'Username must be 3-20 characters: letters, numbers, underscore.'), 400)
  }
  if (password.length < 8) {
    return c.html(authAreaHtml(null, 'Password must be at least 8 characters.'), 400)
  }

  await ensureUsersTable(c.env.DB)
  if (await findUserByUsername(c.env.DB, username)) {
    return c.html(authAreaHtml(null, 'Username is already taken.'), 409)
  }
  const id = await createUser(c.env.DB, username, await hashPassword(password))
  await startSession(c, { id, username })
  return c.html(authAreaHtml({ id, username }))
})

app.post('/login', async (c) => {
  const { username, password } = await readCredentials(c)
  await ensureUsersTable(c.env.DB)
  const user = await findUserByUsername(c.env.DB, username)
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.html(authAreaHtml(null, 'Invalid username or password.'), 401)
  }

  await startSession(c, { id: user.id, username: user.username })
  return c.html(authAreaHtml({ id: user.id, username: user.username }))
})

app.post('/logout', async (c) => {
  await deleteSession(c.env.KV, getCookie(c, SESSION_COOKIE))
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return c.html(authAreaHtml(null))
})

app.get('/health', async (c) => {
  const checks: Record<string, 'ok' | 'error'> = {}

  const probe = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run()
      checks[name] = 'ok'
    } catch {
      checks[name] = 'error'
    }
  }

  await Promise.all([
    probe('d1', () => c.env.DB.prepare('SELECT 1 AS ok').first()),
    probe('kv', () => c.env.KV.get('health:ping')),
    probe('r2', () => c.env.MEDIA.head('health:ping')),
  ])

  const healthy = Object.values(checks).every((v) => v === 'ok')
  return c.json(
    { status: healthy ? 'ok' : 'error', timestamp: new Date().toISOString(), checks },
    healthy ? 200 : 503,
  )
})

export default app
