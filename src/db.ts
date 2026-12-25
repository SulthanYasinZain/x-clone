export interface UserRow {
  id: number
  username: string
  password_hash: string
  display_name: string | null
  bio: string | null
  avatar_key: string | null
}

export interface PostRow {
  id: number
  user_id: number
  content: string
  image_key: string | null
  created_at: string
}

export interface AuthoredPost extends PostRow {
  username: string
  display_name: string | null
  avatar_key: string | null
}

export interface EnrichedPost extends AuthoredPost {
  like_count: number
  repost_count: number
  comment_count: number
  liked: boolean
  reposted: boolean
}

export interface CommentRow {
  id: number
  post_id: number
  user_id: number
  content: string
  created_at: string
  username: string
  display_name: string | null
  avatar_key: string | null
}

const CREATE_USERS = `CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  bio TEXT NOT NULL DEFAULT '',
  avatar_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

const CREATE_POSTS = `CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  content TEXT NOT NULL DEFAULT '',
  image_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

const CREATE_COMMENTS = `CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

const CREATE_LIKES = `CREATE TABLE IF NOT EXISTS likes (
  user_id INTEGER NOT NULL REFERENCES users(id),
  post_id INTEGER NOT NULL REFERENCES posts(id),
  PRIMARY KEY (user_id, post_id)
)`

const CREATE_REPOSTS = `CREATE TABLE IF NOT EXISTS reposts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  post_id INTEGER NOT NULL REFERENCES posts(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, post_id)
)`

const CREATE_FOLLOWS = `CREATE TABLE IF NOT EXISTS follows (
  follower_id INTEGER NOT NULL REFERENCES users(id),
  following_id INTEGER NOT NULL REFERENCES users(id),
  PRIMARY KEY (follower_id, following_id)
)`

// Keep in sync with migrations/. Lazy creation keeps local dev (cf/vite
// simulated D1) working without applying migrations first.
let schemaPromise: Promise<void> | null = null

export function ensureSchema(db: D1Database): Promise<void> {
  // Memoized per isolate: Workers reuse isolates across requests, so the
  // ~11 CREATE/ALTER statements only run on the first request after a cold start.
  schemaPromise ??= runSchema(db).catch((err) => {
    schemaPromise = null
    throw err
  })
  return schemaPromise
}

async function runSchema(db: D1Database): Promise<void> {
  await db.prepare(CREATE_USERS).run()
  // Columns added after users was first created; ignore "duplicate column".
  for (const sql of [
    'ALTER TABLE users ADD COLUMN display_name TEXT',
    "ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''",
    'ALTER TABLE users ADD COLUMN avatar_key TEXT',
  ]) {
    try {
      await db.prepare(sql).run()
    } catch {
      // column already exists
    }
  }
  await db.prepare(CREATE_POSTS).run()
  await db.prepare(CREATE_COMMENTS).run()
  await db.prepare(CREATE_LIKES).run()
  await db.prepare(CREATE_REPOSTS).run()
  await db.prepare(CREATE_FOLLOWS).run()
}

/** Backwards-compatible alias. */
export const ensureUsersTable = ensureSchema

export async function findUserByUsername(
  db: D1Database,
  username: string,
): Promise<UserRow | null> {
  return db
    .prepare(
      'SELECT id, username, password_hash, display_name, bio, avatar_key FROM users WHERE username = ?',
    )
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

export interface ProfileFields {
  display_name: string
  bio: string
  avatar_key?: string | null
}

export async function updateProfile(
  db: D1Database,
  userId: number,
  fields: ProfileFields,
): Promise<void> {
  const sets = ['display_name = ?', 'bio = ?']
  const binds: unknown[] = [fields.display_name, fields.bio]
  if (fields.avatar_key !== undefined) {
    sets.push('avatar_key = ?')
    binds.push(fields.avatar_key)
  }
  binds.push(userId)
  await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run()
}

// --- Posts ---

const AUTHORED_COLUMNS = [
  'p.id, p.user_id, p.content, p.image_key, p.created_at',
  'u.username, u.display_name, u.avatar_key',
  '(SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS like_count',
  '(SELECT COUNT(*) FROM reposts WHERE post_id = p.id) AS repost_count',
  '(SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comment_count',
  'EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) AS liked',
  'EXISTS(SELECT 1 FROM reposts WHERE post_id = p.id AND user_id = ?) AS reposted',
].join(', ')

const AUTHORED_SELECT = 'SELECT ' + AUTHORED_COLUMNS + ' FROM posts p JOIN users u ON u.id = p.user_id'

interface CountedRow extends AuthoredPost {
  like_count: number
  repost_count: number
  comment_count: number
  liked: number | boolean
  reposted: number | boolean
}

function toEnriched(rows: CountedRow[]): EnrichedPost[] {
  return rows.map((row) => ({
    ...row,
    liked: row.liked === true || row.liked === 1,
    reposted: row.reposted === true || row.reposted === 1,
  }))
}

export async function createPost(
  db: D1Database,
  userId: number,
  content: string,
  imageKey: string | null,
): Promise<number> {
  const result = await db
    .prepare('INSERT INTO posts (user_id, content, image_key) VALUES (?, ?, ?)')
    .bind(userId, content, imageKey)
    .run()
  return result.meta.last_row_id as number
}

export async function postExists(db: D1Database, postId: number): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM posts WHERE id = ?').bind(postId).first()
  return row !== null
}

export async function getAuthoredPostById(
  db: D1Database,
  postId: number,
  viewerId: number | null,
): Promise<EnrichedPost | null> {
  const { results } = await db
    .prepare(AUTHORED_SELECT + ' WHERE p.id = ?')
    .bind(viewerId, viewerId, postId)
    .all<CountedRow>()
  return toEnriched(results)[0] ?? null
}

export async function listFeedPosts(
  db: D1Database,
  userId: number,
  viewerId: number | null,
): Promise<EnrichedPost[]> {
  const { results } = await db
    .prepare(
      AUTHORED_SELECT +
        ' WHERE p.user_id = ? OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?)' +
        ' ORDER BY p.id DESC LIMIT 50',
    )
    .bind(viewerId, viewerId, userId, userId)
    .all<CountedRow>()
  return toEnriched(results)
}

export async function listPostsByAuthor(
  db: D1Database,
  authorId: number,
  viewerId: number | null,
): Promise<EnrichedPost[]> {
  const { results } = await db
    .prepare(AUTHORED_SELECT + ' WHERE p.user_id = ? ORDER BY p.id DESC LIMIT 50')
    .bind(viewerId, viewerId, authorId)
    .all<CountedRow>()
  return toEnriched(results)
}

export async function listRepostedPosts(
  db: D1Database,
  userId: number,
  viewerId: number | null,
): Promise<EnrichedPost[]> {
  const { results } = await db
    .prepare(
      'SELECT ' + AUTHORED_COLUMNS +
        ' FROM reposts r JOIN posts p ON p.id = r.post_id JOIN users u ON u.id = p.user_id' +
        ' WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 50',
    )
    .bind(viewerId, viewerId, userId)
    .all<CountedRow>()
  return toEnriched(results)
}

// --- Comments ---

export async function createComment(
  db: D1Database,
  postId: number,
  userId: number,
  content: string,
): Promise<number> {
  const result = await db
    .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .bind(postId, userId, content)
    .run()
  return result.meta.last_row_id as number
}

export async function listComments(db: D1Database, postId: number): Promise<CommentRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
              u.username, u.display_name, u.avatar_key
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? ORDER BY c.id ASC`,
    )
    .bind(postId)
    .all<CommentRow>()
  return results
}

// --- Likes & reposts ---

async function countWhere(db: D1Database, sql: string, ...binds: unknown[]): Promise<number> {
  const row = await db.prepare(sql).bind(...binds).first<{ n: number }>()
  return Number(row?.n ?? 0)
}

async function existsRow(db: D1Database, sql: string, ...binds: unknown[]): Promise<boolean> {
  const row = await db.prepare(sql).bind(...binds).first()
  return row !== null
}

/** Toggles a like/repost row. Returns the new active state. */
async function togglePostRow(
  db: D1Database,
  table: 'likes' | 'reposts',
  userId: number,
  postId: number,
): Promise<boolean> {
  const existing = await db
    .prepare(`SELECT user_id FROM ${table} WHERE user_id = ? AND post_id = ?`)
    .bind(userId, postId)
    .first()
  if (existing) {
    await db
      .prepare(`DELETE FROM ${table} WHERE user_id = ? AND post_id = ?`)
      .bind(userId, postId)
      .run()
    return false
  }
  await db.prepare(`INSERT INTO ${table} (user_id, post_id) VALUES (?, ?)`).bind(userId, postId).run()
  return true
}

export const toggleLike = (db: D1Database, userId: number, postId: number) =>
  togglePostRow(db, 'likes', userId, postId)

export const toggleRepost = (db: D1Database, userId: number, postId: number) =>
  togglePostRow(db, 'reposts', userId, postId)

// --- Follows ---

export async function isFollowing(
  db: D1Database,
  followerId: number,
  followingId: number,
): Promise<boolean> {
  return existsRow(
    db,
    'SELECT follower_id FROM follows WHERE follower_id = ? AND following_id = ?',
    followerId,
    followingId,
  )
}

/** Toggles a follow row. Returns the new following state. */
export async function toggleFollow(
  db: D1Database,
  followerId: number,
  followingId: number,
): Promise<boolean> {
  if (await isFollowing(db, followerId, followingId)) {
    await db
      .prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?')
      .bind(followerId, followingId)
      .run()
    return false
  }
  await db
    .prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)')
    .bind(followerId, followingId)
    .run()
  return true
}

export async function followerCount(db: D1Database, userId: number): Promise<number> {
  return countWhere(db, 'SELECT COUNT(*) AS n FROM follows WHERE following_id = ?', userId)
}

export async function followingCount(db: D1Database, userId: number): Promise<number> {
  return countWhere(db, 'SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?', userId)
}

export type PublicUser = Pick<UserRow, 'id' | 'username' | 'display_name' | 'bio' | 'avatar_key'>

export async function listFollowingUsers(db: D1Database, userId: number): Promise<PublicUser[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_key
       FROM follows f JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = ? ORDER BY u.username ASC`,
    )
    .bind(userId)
    .all<PublicUser>()
  return results
}

export async function listFollowerUsers(db: D1Database, userId: number): Promise<PublicUser[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_key
       FROM follows f JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ? ORDER BY u.username ASC`,
    )
    .bind(userId)
    .all<PublicUser>()
  return results
}