export interface FakeUserRow {
  id: number
  username: string
  password_hash: string
  display_name: string | null
  bio: string | null
  avatar_key: string | null
}

interface PostRow {
  id: number
  user_id: number
  content: string
  image_key: string | null
  created_at: string
}

interface CommentRow {
  id: number
  post_id: number
  user_id: number
  content: string
  created_at: string
}

export function makeFakeEnv() {
  const users: FakeUserRow[] = []
  const usersByName = new Map<string, FakeUserRow>()
  const posts: PostRow[] = []
  const comments: CommentRow[] = []
  const likes: { user_id: number; post_id: number }[] = []
  const reposts: { user_id: number; post_id: number }[] = []
  const follows: { follower_id: number; following_id: number }[] = []
  const kvStore = new Map<string, string>()
  const mediaStore = new Map<string, { bytes: ArrayBuffer; contentType: string }>()

  const userById = (id: number) => users.find((u) => u.id === id)
  const authored = (post: PostRow, viewerId?: number | null) => {
    const u = userById(post.user_id)
    return {
      ...post,
      username: u?.username ?? '',
      display_name: u?.display_name ?? null,
      avatar_key: u?.avatar_key ?? null,
      like_count: likes.filter((r) => r.post_id === post.id).length,
      repost_count: reposts.filter((r) => r.post_id === post.id).length,
      comment_count: comments.filter((r) => r.post_id === post.id).length,
      liked: viewerId != null && likes.some((r) => r.post_id === post.id && r.user_id === viewerId),
      reposted: viewerId != null && reposts.some((r) => r.post_id === post.id && r.user_id === viewerId),
    }
  }
  const publicUser = (u: FakeUserRow) => ({
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    bio: u.bio,
    avatar_key: u.avatar_key,
  })

  const DB = {
    prepare: (sql: string) => {
      const n = sql.replace(/\s+/g, ' ').toLowerCase()
      let bound: unknown[] = []
      const stmt = {
        bind(...args: unknown[]) {
          bound = args
          return stmt
        },
        first: async () => {
          if (n.includes('count(*)')) {
            let count = 0
            if (n.includes('from likes')) count = likes.filter((r) => r.post_id === Number(bound[0])).length
            else if (n.includes('from reposts')) count = reposts.filter((r) => r.post_id === Number(bound[0])).length
            else if (n.includes('from comments')) count = comments.filter((r) => r.post_id === Number(bound[0])).length
            else if (n.includes('from follows') && n.includes('following_id')) count = follows.filter((r) => r.following_id === Number(bound[0])).length
            else if (n.includes('from follows')) count = follows.filter((r) => r.follower_id === Number(bound[0])).length
            return { n: count }
          }
          if (n.includes('from users')) {
            if (n.includes('where username')) return usersByName.get(String(bound[0])) ?? null
            if (n.includes('where id')) return userById(Number(bound[0])) ?? null
            return null
          }
          if (n.includes('from likes')) {
            return likes.find((r) => r.user_id === Number(bound[0]) && r.post_id === Number(bound[1])) ?? null
          }
          if (n.includes('from reposts')) {
            return reposts.find((r) => r.user_id === Number(bound[0]) && r.post_id === Number(bound[1])) ?? null
          }
          if (n.includes('from follows')) {
            return follows.find((r) => r.follower_id === Number(bound[0]) && r.following_id === Number(bound[1])) ?? null
          }
          if (n.includes('from posts')) {
            const post = posts.find((p) => p.id === Number(bound[0]))
            return post ? { id: post.id } : null
          }
          return { ok: 1 }
        },
        all: async () => {
          if (n.includes('count(*)') && n.includes('group by')) {
            const tableRows = n.includes('from likes')
              ? likes
              : n.includes('from reposts')
                ? reposts
                : comments
            const ids = bound.map(Number)
            const results = ids
              .filter((id) => tableRows.some((r) => r.post_id === id))
              .map((id) => ({ post_id: id, n: tableRows.filter((r) => r.post_id === id).length }))
            return { results }
          }
          if (n.includes('select post_id from likes')) {
            const [userId, ...ids] = bound
            const idNums = ids.map(Number)
            return {
              results: likes
                .filter((r) => r.user_id === Number(userId) && idNums.includes(r.post_id))
                .map((r) => ({ post_id: r.post_id })),
            }
          }
          if (n.includes('select post_id from reposts')) {
            const [userId, ...ids] = bound
            const idNums = ids.map(Number)
            return {
              results: reposts
                .filter((r) => r.user_id === Number(userId) && idNums.includes(r.post_id))
                .map((r) => ({ post_id: r.post_id })),
            }
          }
          if (n.includes('from follows f join users')) {
            if (n.includes('on u.id = f.following_id')) {
              const rows = follows
                .filter((f) => f.follower_id === Number(bound[0]))
                .map((f) => userById(f.following_id))
                .filter((u): u is FakeUserRow => !!u)
                .sort((a, b) => a.username.localeCompare(b.username))
                .map(publicUser)
              return { results: rows }
            }
            const rows = follows
              .filter((f) => f.following_id === Number(bound[0]))
              .map((f) => userById(f.follower_id))
              .filter((u): u is FakeUserRow => !!u)
              .sort((a, b) => a.username.localeCompare(b.username))
              .map(publicUser)
            return { results: rows }
          }
          if (n.includes('from comments c')) {
            const rows = comments
              .filter((c) => c.post_id === Number(bound[0]))
              .sort((a, b) => a.id - b.id)
              .map((c) => {
                const u = userById(c.user_id)
                return {
                  ...c,
                  username: u?.username ?? '',
                  display_name: u?.display_name ?? null,
                  avatar_key: u?.avatar_key ?? null,
                }
              })
            return { results: rows }
          }
          if (n.includes('from reposts r')) {
            const rows = reposts
              .filter((r) => r.user_id === Number(bound[2]))
              .reverse()
              .map((r) => posts.find((p) => p.id === r.post_id))
              .filter((p): p is PostRow => !!p)
              .map((p) => authored(p, Number(bound[0])))
            return { results: rows }
          }
          if (n.includes('from posts')) {
            const viewerId = Number(bound[0])
            let rows: PostRow[]
            if (n.includes('where p.id')) {
              rows = posts.filter((p) => p.id === Number(bound[2]))
            } else if (n.includes('select following_id from follows')) {
              const me = Number(bound[2])
              rows = posts.filter(
                (p) => p.user_id === me || follows.some((f) => f.follower_id === me && f.following_id === p.user_id),
              )
            } else if (n.includes('where p.user_id')) {
              rows = posts.filter((p) => p.user_id === Number(bound[2]))
            } else {
              rows = [...posts]
            }
            return {
              results: [...rows].sort((a, b) => b.id - a.id).map((p) => authored(p, viewerId)),
            }
          }
          return { results: [] }
        },
        run: async () => {
          if (n.startsWith('create') || n.startsWith('alter')) return { meta: {} }
          if (n.includes('insert into users')) {
            const [username, password_hash] = bound as [string, string]
            const row: FakeUserRow = {
              id: users.length + 1,
              username,
              password_hash,
              display_name: null,
              bio: '',
              avatar_key: null,
            }
            users.push(row)
            usersByName.set(username, row)
            return { meta: { last_row_id: row.id } }
          }
          if (n.includes('insert into posts')) {
            const [user_id, content, image_key] = bound as [number, string, string | null]
            const row: PostRow = {
              id: posts.length + 1,
              user_id: Number(user_id),
              content: String(content),
              image_key: image_key ?? null,
              created_at: new Date().toISOString(),
            }
            posts.push(row)
            return { meta: { last_row_id: row.id } }
          }
          if (n.includes('insert into comments')) {
            const [post_id, user_id, content] = bound as [number, number, string]
            const row: CommentRow = {
              id: comments.length + 1,
              post_id: Number(post_id),
              user_id: Number(user_id),
              content: String(content),
              created_at: new Date().toISOString(),
            }
            comments.push(row)
            return { meta: { last_row_id: row.id } }
          }
          if (n.includes('insert into likes')) {
            const [user_id, post_id] = bound as [number, number]
            if (!likes.some((r) => r.user_id === Number(user_id) && r.post_id === Number(post_id))) {
              likes.push({ user_id: Number(user_id), post_id: Number(post_id) })
            }
            return { meta: {} }
          }
          if (n.includes('insert into reposts')) {
            const [user_id, post_id] = bound as [number, number]
            if (!reposts.some((r) => r.user_id === Number(user_id) && r.post_id === Number(post_id))) {
              reposts.push({ user_id: Number(user_id), post_id: Number(post_id) })
            }
            return { meta: {} }
          }
          if (n.includes('insert into follows')) {
            const [follower_id, following_id] = bound as [number, number]
            if (!follows.some((r) => r.follower_id === Number(follower_id) && r.following_id === Number(following_id))) {
              follows.push({ follower_id: Number(follower_id), following_id: Number(following_id) })
            }
            return { meta: {} }
          }
          if (n.includes('delete from likes')) {
            const i = likes.findIndex((r) => r.user_id === Number(bound[0]) && r.post_id === Number(bound[1]))
            if (i >= 0) likes.splice(i, 1)
            return { meta: {} }
          }
          if (n.includes('delete from reposts')) {
            const i = reposts.findIndex((r) => r.user_id === Number(bound[0]) && r.post_id === Number(bound[1]))
            if (i >= 0) reposts.splice(i, 1)
            return { meta: {} }
          }
          if (n.includes('delete from follows')) {
            const i = follows.findIndex((r) => r.follower_id === Number(bound[0]) && r.following_id === Number(bound[1]))
            if (i >= 0) follows.splice(i, 1)
            return { meta: {} }
          }
          if (n.includes('update users')) {
            const setPart = n.slice(n.indexOf('set ') + 4, n.indexOf(' where'))
            const cols = [...setPart.matchAll(/(\w+) = \?/g)].map((m) => m[1])
            const row = userById(Number(bound[bound.length - 1]))
            if (row) {
              cols.forEach((col, i) => {
                ;(row as unknown as Record<string, unknown>)[col] = bound[i]
              })
            }
            return { meta: {} }
          }
          return { meta: {} }
        },
      }
      return stmt
    },
  }

  const KV = {
    get: async (key: string) => kvStore.get(key) ?? null,
    put: async (key: string, value: string) => {
      kvStore.set(key, value)
    },
    delete: async (key: string) => {
      kvStore.delete(key)
    },
  }

  const MEDIA = {
    put: async (key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }) => {
      mediaStore.set(key, {
        bytes: value,
        contentType: opts?.httpMetadata?.contentType ?? 'application/octet-stream',
      })
    },
    get: async (key: string) => {
      const hit = mediaStore.get(key)
      if (!hit) return null
      return {
        httpMetadata: { contentType: hit.contentType },
        arrayBuffer: async () => hit.bytes,
      }
    },
    head: async (key: string) => (mediaStore.has(key) ? {} : null),
  }

  return { env: { DB, KV, MEDIA } as unknown as Env, users: usersByName, kvStore, mediaStore }
}