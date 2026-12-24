export interface UserRow {
  id: number
  username: string
  password_hash: string
}

// Keep in sync with migrations/0001_users.sql. Lazy creation keeps local
// dev (cf/vite simulated D1) working without applying migrations first.
export async function ensureUsersTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS users (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         username TEXT NOT NULL UNIQUE,
         password_hash TEXT NOT NULL,
         created_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`,
    )
    .run()
}

export async function findUserByUsername(
  db: D1Database,
  username: string,
): Promise<UserRow | null> {
  return db
    .prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
    .bind(username)
    .first<UserRow>()
}

export async function createUser(
  db: D1Database,
  username: string,
  passwordHash: string,
): Promise<number> {
  const result = await db
    .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
    .bind(username, passwordHash)
    .run()
  return result.meta.last_row_id as number
}
