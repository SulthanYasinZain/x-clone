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
import {
  createComment,
  createPost,
  createUser,
  ensureSchema,
  findUserByUsername,
  followerCount,
  followingCount,
  getAuthoredPostById,
  isFollowing,
  listComments,
  listFeedPosts,
  listFollowerUsers,
  listFollowingUsers,
  listPostsByAuthor,
  listRepostedPosts,
  postExists,
  toggleFollow,
  toggleLike,
  toggleRepost,
  updateProfile,
} from './db'
import {
  commentHtml,
  composerHtml,
  followButtonHtml,
  likeButtonHtml,
  postArticleHtml,
  profileHeaderHtml,
  repostButtonHtml,
  userRowHtml,
} from './feed'
import { authAreaHtml, escapeHtml, landingHtml, layoutHtml } from './pages'
import { rateLimit, requestLogger, securityHeaders } from './security'

const app = new Hono<{ Bindings: Env }>()

app.use('*', securityHeaders)
app.use('*', requestLogger)
app.use('/login', rateLimit('login', 5, 60))
app.use('/register', rateLimit('register', 5, 60))
const writeLimit = rateLimit('write', 60, 60)
app.use('/posts', writeLimit)
app.use('/posts/:id/comments', writeLimit)
app.use('/posts/:id/like', writeLimit)
app.use('/posts/:id/repost', writeLimit)
app.use('/users/:username/follow', writeLimit)
app.use('/profile', writeLimit)

type AppContext = Context<{ Bindings: Env }>
type ErrorStatus = 400 | 401 | 404 | 413 | 415

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function alert(c: AppContext, message: string, status: ErrorStatus) {
  return c.html(`<p class="alert" role="alert">${escapeHtml(message)}</p>`, status)
}

function pageResponse(
  c: AppContext,
  user: SessionUser,
  title: string,
  body: string,
  status: 200 | 404 = 200,
) {
  // HTMX navigation (hx-get + hx-push-url) swaps only the body into #app;
  // direct browser loads get the full layout.
  if (c.req.header('HX-Request')) return c.html(body, status)
  return c.html(layoutHtml(title, user, body), status)
}

async function currentUser(c: AppContext): Promise<SessionUser | null> {
  return getSessionUser(c.env.KV, getCookie(c, SESSION_COOKIE))
}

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

type UploadResult =
  | { ok: true; key: string | null }
  | { ok: false; error: string; status: 400 | 413 | 415 }

async function optionalImageKey(
  c: AppContext,
  input: unknown,
  userId: number,
  prefix: string,
): Promise<UploadResult> {
  if (input === undefined || input === null || input === '') return { ok: true, key: null }
  if (!(input instanceof File)) return { ok: false, error: 'Expected an image file.', status: 400 }
  if (input.size === 0 && input.name === '') return { ok: true, key: null }
  if (!input.type.startsWith('image/')) {
    return { ok: false, error: 'Image must be an image file.', status: 415 }
  }
  if (input.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Image must be 5 MB or smaller.', status: 413 }
  }
  const extFromName = input.name.match(/\.([a-z0-9]{1,5})$/i)?.[1]
  const extByType: Record<string, string> = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/avif': '.avif',
  }
  const ext = extFromName ? `.${extFromName.toLowerCase()}` : (extByType[input.type] ?? '')
  const key = `${prefix}/${userId}/${crypto.randomUUID()}${ext}`
  await c.env.MEDIA.put(key, await input.arrayBuffer(), {
    httpMetadata: { contentType: input.type },
  })
  return { ok: true, key }
}

function parseId(raw: string | undefined): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

// --- Landing / home feed ---

app.get('/', async (c) => {
  const user = await currentUser(c)
  if (!user) return c.html(landingHtml())

  await ensureSchema(c.env.DB)
  const posts = await listFeedPosts(c.env.DB, user.id, user.id)
  const body = `
    ${composerHtml()}
    <div id="feed">${posts.map(postArticleHtml).join('') || '<p class="empty">No posts yet. Follow people, or write the first one.</p>'}</div>`
  return pageResponse(c, user, 'Home', body)
})

// --- Auth ---

app.post('/register', async (c) => {
  const { username, password } = await readCredentials(c)
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return c.html(authAreaHtml(null, 'Username must be 3-20 characters: letters, numbers, underscore.'), 400)
  }
  if (password.length < 8) {
    return c.html(authAreaHtml(null, 'Password must be at least 8 characters.'), 400)
  }

  await ensureSchema(c.env.DB)
  if (await findUserByUsername(c.env.DB, username)) {
    return c.html(authAreaHtml(null, 'Username is already taken.'), 409)
  }
  const id = await createUser(c.env.DB, username, await hashPassword(password))
  await startSession(c, { id, username })
  return c.html(authAreaHtml({ id, username }))
})

app.post('/login', async (c) => {
  const { username, password } = await readCredentials(c)
  await ensureSchema(c.env.DB)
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
  // HTMX calls (landing page) swap a fragment; plain form posts (app pages) redirect home.
  if (c.req.header('HX-Request')) return c.html(authAreaHtml(null))
  return c.redirect('/')
})

// --- Media (R2) ---

app.get('/media/*', async (c) => {
  const key = decodeURIComponent(c.req.path.slice('/media/'.length))
  if (!key) return c.text('Not found', 404)
  const object = await c.env.MEDIA.get(key)
  if (!object) return c.text('Not found', 404)
  return c.body(await object.arrayBuffer(), 200, {
    'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    'cache-control': 'public, max-age=31536000, immutable',
  })
})

// --- Posts & comments ---

app.post('/posts', async (c) => {
  const user = await currentUser(c)
  if (!user) return alert(c, 'Please log in.', 401)

  await ensureSchema(c.env.DB)
  const body = await c.req.parseBody()
  const content = String(body.content ?? '').trim()
  if (content.length > 280) return alert(c, 'Posts are 280 characters or fewer.', 400)

  const upload = await optionalImageKey(c, body.image, user.id, 'posts')
  if (!upload.ok) return alert(c, upload.error, upload.status)
  if (!content && !upload.key) return alert(c, 'Write something or attach an image.', 400)

  const id = await createPost(c.env.DB, user.id, content, upload.key)
  const authored = await getAuthoredPostById(c.env.DB, id, user.id)
  if (!authored) return alert(c, 'Could not load the post.', 400)
  return c.html(postArticleHtml(authored))
})

app.get('/posts/:id', async (c) => {
  const user = await currentUser(c)
  if (!user) return c.html(landingHtml())

  await ensureSchema(c.env.DB)
  const postId = parseId(c.req.param('id'))
  const authored = postId ? await getAuthoredPostById(c.env.DB, postId, user.id) : null
  if (!authored) {
    return pageResponse(c, user, 'Post not found', '<p class="empty">Post not found.</p>', 404)
  }

  const comments = await listComments(c.env.DB, authored.id)
  const body = `
    <a class="back-link" href="/" hx-get="/" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">&larr; Home</a>
    ${postArticleHtml(authored)}
    <form class="comment-form" hx-post="/posts/${authored.id}/comments" hx-target="#comments" hx-swap="afterbegin">
      <input name="content" maxlength="280" required placeholder="Add a comment" aria-label="Comment" />
      <button class="btn btn-accent btn-sm" type="submit">Reply</button>
    </form>
    <div id="comments">${comments.map(commentHtml).join('') || '<p class="empty">No comments yet.</p>'}</div>`
  return pageResponse(c, user, 'Post', body)
})

app.post('/posts/:id/comments', async (c) => {
  const user = await currentUser(c)
  if (!user) return alert(c, 'Please log in.', 401)

  await ensureSchema(c.env.DB)
  const postId = parseId(c.req.param('id'))
  if (!postId || !(await postExists(c.env.DB, postId))) return alert(c, 'Post not found.', 404)

  const body = await c.req.parseBody()
  const content = String(body.content ?? '').trim()
  if (!content) return alert(c, 'Comment cannot be empty.', 400)
  if (content.length > 280) return alert(c, 'Comments are 280 characters or fewer.', 400)

  const id = await createComment(c.env.DB, postId, user.id, content)
  const created = (await listComments(c.env.DB, postId)).find((comment) => comment.id === id)
  if (!created) return alert(c, 'Could not load the comment.', 400)
  return c.html(commentHtml(created))
})

async function togglePostAction(c: AppContext, kind: 'like' | 'repost') {
  const user = await currentUser(c)
  if (!user) return alert(c, 'Please log in.', 401)

  await ensureSchema(c.env.DB)
  const postId = parseId(c.req.param('id'))
  if (!postId || !(await postExists(c.env.DB, postId))) return alert(c, 'Post not found.', 404)

  if (kind === 'like') {
    await toggleLike(c.env.DB, user.id, postId)
  } else {
    await toggleRepost(c.env.DB, user.id, postId)
  }
  const authored = await getAuthoredPostById(c.env.DB, postId, user.id)
  if (!authored) return alert(c, 'Post not found.', 404)
  return c.html(kind === 'like' ? likeButtonHtml(authored) : repostButtonHtml(authored))
}

app.post('/posts/:id/like', (c) => togglePostAction(c, 'like'))
app.post('/posts/:id/repost', (c) => togglePostAction(c, 'repost'))

// --- Profiles & follows ---

app.get('/users/:username', async (c) => {
  const viewer = await currentUser(c)
  if (!viewer) return c.html(landingHtml())

  await ensureSchema(c.env.DB)
  const profile = await findUserByUsername(c.env.DB, (c.req.param('username') ?? ''))
  if (!profile) {
    return pageResponse(c, viewer, 'User not found', '<p class="empty">User not found.</p>', 404)
  }

  const [followers, following, posts, reposts, followingUsers, followerUsers] = await Promise.all([
    followerCount(c.env.DB, profile.id),
    followingCount(c.env.DB, profile.id),
    listPostsByAuthor(c.env.DB, profile.id, viewer.id),
    listRepostedPosts(c.env.DB, profile.id, viewer.id),
    listFollowingUsers(c.env.DB, profile.id),
    listFollowerUsers(c.env.DB, profile.id),
  ])
  const isSelf = viewer.id === profile.id
  const isFollowingUser = !isSelf && (await isFollowing(c.env.DB, viewer.id, profile.id))

  const body = `
    <div id="profile-header">${profileHeaderHtml(profile, {
      viewerId: viewer.id,
      isFollowing: isFollowingUser,
      followers,
      following,
    })}</div>
    <h2 class="section-title">Posts</h2>
    <div>${posts.map(postArticleHtml).join('') || '<p class="empty">No posts yet.</p>'}</div>
    ${
      reposts.length
        ? `<h2 class="section-title">Reposts</h2><div>${reposts.map(postArticleHtml).join('')}</div>`
        : ''
    }
    <h2 class="section-title">Following</h2>
    <div>${followingUsers.map(userRowHtml).join('') || '<p class="empty">Not following anyone yet.</p>'}</div>
    <h2 class="section-title">Followers</h2>
    <div>${followerUsers.map(userRowHtml).join('') || '<p class="empty">No followers yet.</p>'}</div>`
  return pageResponse(c, viewer, `@${profile.username}`, body)
})

app.post('/users/:username/follow', async (c) => {
  const user = await currentUser(c)
  if (!user) return alert(c, 'Please log in.', 401)

  await ensureSchema(c.env.DB)
  const target = await findUserByUsername(c.env.DB, (c.req.param('username') ?? ''))
  if (!target) return alert(c, 'User not found.', 404)
  if (target.id === user.id) return alert(c, 'You cannot follow yourself.', 400)

  const following = await toggleFollow(c.env.DB, user.id, target.id)
  return c.html(followButtonHtml(target.username, following))
})

app.post('/profile', async (c) => {
  const user = await currentUser(c)
  if (!user) return alert(c, 'Please log in.', 401)

  await ensureSchema(c.env.DB)
  const body = await c.req.parseBody()
  const displayName = String(body.display_name ?? '').trim()
  const bio = String(body.bio ?? '').trim()
  if (displayName.length > 50) return alert(c, 'Display name is 50 characters or fewer.', 400)
  if (bio.length > 160) return alert(c, 'Bio is 160 characters or fewer.', 400)

  const upload = await optionalImageKey(c, body.avatar, user.id, 'avatars')
  if (!upload.ok) return alert(c, upload.error, upload.status)

  await updateProfile(c.env.DB, user.id, {
    display_name: displayName,
    bio,
    avatar_key: upload.key ?? undefined,
  })
  const refreshed = await findUserByUsername(c.env.DB, user.username)
  if (!refreshed) return alert(c, 'Could not load your profile.', 400)

  const [followers, following] = await Promise.all([
    followerCount(c.env.DB, refreshed.id),
    followingCount(c.env.DB, refreshed.id),
  ])
  return c.html(
    profileHeaderHtml(refreshed, { viewerId: user.id, isFollowing: false, followers, following }),
  )
})

// --- Health ---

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