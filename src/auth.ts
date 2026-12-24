export interface SessionUser {
  id: number
  username: string
}

export const SESSION_COOKIE = 'session'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days

const PBKDF2_ITERATIONS = 100_000

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return null
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

async function deriveBits(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await deriveBits(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
  const iterations = Number(parts[1])
  const salt = fromHex(parts[2])
  const expected = fromHex(parts[3])
  if (!salt || !expected || !Number.isInteger(iterations) || iterations <= 0) return false

  const actual = await deriveBits(password, salt, iterations)
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i]
  return diff === 0
}

export async function createSession(kv: KVNamespace, user: SessionUser): Promise<string> {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)))
  await kv.put(`session:${token}`, JSON.stringify(user), {
    expirationTtl: SESSION_TTL_SECONDS,
  })
  return token
}

export async function getSessionUser(
  kv: KVNamespace,
  token: string | undefined,
): Promise<SessionUser | null> {
  if (!token) return null
  try {
    const raw = await kv.get(`session:${token}`)
    if (!raw) return null
    const user = JSON.parse(raw) as SessionUser
    if (typeof user.id !== 'number' || typeof user.username !== 'string') return null
    return user
  } catch {
    return null
  }
}

export async function deleteSession(kv: KVNamespace, token: string | undefined): Promise<void> {
  if (token) await kv.delete(`session:${token}`)
}
