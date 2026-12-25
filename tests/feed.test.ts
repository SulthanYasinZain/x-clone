import { beforeEach, describe, expect, it } from 'vitest'
import app from '../src/index'
import { makeFakeEnv } from './fakeEnv'

let ctx: ReturnType<typeof makeFakeEnv>

beforeEach(() => {
  ctx = makeFakeEnv()
})

async function get(path: string, cookie?: string) {
  const res = await app.fetch(
    new Request(`http://localhost${path}`, {
      headers: cookie ? { Cookie: cookie } : {},
    }),
    ctx.env,
  )
  return { res, text: await res.text() }
}

async function postForm(path: string, fields: Record<string, string>, cookie?: string) {
  const res = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'HX-Request': 'true',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: new URLSearchParams(fields).toString(),
    }),
    ctx.env,
  )
  return { res, text: await res.text() }
}

async function postMultipart(path: string, data: FormData, cookie?: string) {
  const res = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'HX-Request': 'true', ...(cookie ? { Cookie: cookie } : {}) },
      body: data,
    }),
    ctx.env,
  )
  return { res, text: await res.text() }
}

async function register(username: string): Promise<string> {
  const { res } = await postForm('/register', { username, password: 'password123' })
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie') ?? ''
  expect(cookie).toContain('session=')
  return cookie.split(';')[0]
}

async function createPost(cookie: string, content: string): Promise<string> {
  const data = new FormData()
  data.set('content', content)
  const { res, text } = await postMultipart('/posts', data, cookie)
  expect(res.status).toBe(200)
  const id = text.match(/id="post-(\d+)"/)?.[1]
  if (!id) throw new Error(`post id not found in response: ${text}`)
  return id
}

describe('posts', () => {
  it('creates a post and shows it in the feed', async () => {
    const alice = await register('alice')
    const { res, text } = await postMultipart(
      '/posts',
      (() => {
        const data = new FormData()
        data.set('content', 'hello world')
        return data
      })(),
      alice,
    )
    expect(res.status).toBe(200)
    expect(text).toContain('hello world')
    expect(text).toContain('@alice')

    const { text: home } = await get('/', alice)
    expect(home).toContain('hello world')
    expect(home).toContain('What')
  })

  it('rejects an empty post without an image', async () => {
    const alice = await register('alice')
    const data = new FormData()
    data.set('content', '')
    const { res, text } = await postMultipart('/posts', data, alice)
    expect(res.status).toBe(400)
    expect(text).toContain('Write something')
  })

  it('rejects unauthenticated post creation', async () => {
    const data = new FormData()
    data.set('content', 'hi')
    const { res } = await postMultipart('/posts', data)
    expect(res.status).toBe(401)
  })

  it('accepts an image-only post and serves the image from /media', async () => {
    const alice = await register('alice')
    const data = new FormData()
    data.set('content', '')
    data.set('image', new File(['png-bytes'], 'pic.png', { type: 'image/png' }))
    const { res, text } = await postMultipart('/posts', data, alice)
    expect(res.status).toBe(200)

    const src = text.match(/src="(\/media\/[^"]+)"/)?.[1]
    if (!src) throw new Error(`media src not found in response: ${text}`)
    expect(src).toContain('/media/posts/')

    const media = await get(src)
    expect(media.res.status).toBe(200)
    expect(media.res.headers.get('content-type')).toContain('image/png')
    expect(media.text).toContain('png-bytes')
  })

  it('rejects a non-image upload', async () => {
    const alice = await register('alice')
    const data = new FormData()
    data.set('content', 'hi')
    data.set('image', new File(['hello'], 'note.txt', { type: 'text/plain' }))
    const { res, text } = await postMultipart('/posts', data, alice)
    expect(res.status).toBe(415)
    expect(text).toContain('image file')
  })
})

describe('comments', () => {
  it('adds a comment visible on the post page', async () => {
    const alice = await register('alice')
    const bob = await register('bob')
    const postId = await createPost(alice, 'first post')

    const { res, text } = await postForm(`/posts/${postId}/comments`, { content: 'nice!' }, bob)
    expect(res.status).toBe(200)
    expect(text).toContain('nice!')
    expect(text).toContain('@bob')

    const { text: page } = await get(`/posts/${postId}`, alice)
    expect(page).toContain('nice!')
  })
})

describe('likes and reposts', () => {
  it('toggles a like on and off with an updated count', async () => {
    const alice = await register('alice')
    const bob = await register('bob')
    const postId = await createPost(alice, 'like me')

    const liked = await postForm(`/posts/${postId}/like`, {}, bob)
    expect(liked.res.status).toBe(200)
    expect(liked.text).toContain('active-like')
    expect(liked.text).toContain('<span>1</span>')

    const unliked = await postForm(`/posts/${postId}/like`, {}, bob)
    expect(unliked.res.status).toBe(200)
    expect(unliked.text).toContain('aria-pressed="false"')
    expect(unliked.text).toContain('<span>0</span>')
  })

  it('toggles a repost on', async () => {
    const alice = await register('alice')
    const bob = await register('bob')
    const postId = await createPost(alice, 'repost me')

    const { res, text } = await postForm(`/posts/${postId}/repost`, {}, bob)
    expect(res.status).toBe(200)
    expect(text).toContain('active-repost')
    expect(text).toContain('<span>1</span>')
  })
})

describe('follow and profiles', () => {
  it('followed users posts appear in the follower feed', async () => {
    const alice = await register('alice')
    const bob = await register('bob')
    await createPost(alice, 'alice says hi')

    const before = await get('/', bob)
    expect(before.text).not.toContain('alice says hi')

    const follow = await postForm('/users/alice/follow', {}, bob)
    expect(follow.res.status).toBe(200)
    expect(follow.text).toContain('Following')

    const after = await get('/', bob)
    expect(after.text).toContain('alice says hi')
  })

  it('unfollows when toggled again', async () => {
    await register('alice')
    const bob = await register('bob')
    await postForm('/users/alice/follow', {}, bob)
    const again = await postForm('/users/alice/follow', {}, bob)
    expect(again.res.status).toBe(200)
    expect(again.text).toContain('>Follow<')
    expect(again.text).not.toContain('Following')
  })

  it('cannot follow yourself', async () => {
    const alice = await register('alice')
    const { res, text } = await postForm('/users/alice/follow', {}, alice)
    expect(res.status).toBe(400)
    expect(text).toContain('yourself')
  })

  it('updates display name and bio on the profile', async () => {
    const alice = await register('alice')
    const data = new FormData()
    data.set('display_name', 'Alice A')
    data.set('bio', 'hello bio')
    const { res, text } = await postMultipart('/profile', data, alice)
    expect(res.status).toBe(200)
    expect(text).toContain('Alice A')
    expect(text).toContain('hello bio')

    const { text: profile } = await get('/users/alice', alice)
    expect(profile).toContain('Alice A')
    expect(profile).toContain('hello bio')
  })

  it('accepts an avatar upload and shows it on the profile', async () => {
    const alice = await register('alice')
    const data = new FormData()
    data.set('display_name', 'Alice')
    data.set('bio', '')
    data.set('avatar', new File(['avatar-bytes'], 'me.png', { type: 'image/png' }))
    const { res, text } = await postMultipart('/profile', data, alice)
    expect(res.status).toBe(200)
    expect(text).toContain('/media/avatars/')

    const { text: profile } = await get('/users/alice', alice)
    expect(profile).toContain('/media/avatars/')
  })

  it('shows a users posts on their profile', async () => {
    const alice = await register('alice')
    const bob = await register('bob')
    await createPost(alice, 'profile post')

    const { text: profile } = await get('/users/alice', bob)
    expect(profile).toContain('profile post')
    expect(profile).toContain('@alice')
  })
})

describe('HTMX navigation', () => {
  it('returns only the body fragment for HX requests', async () => {
    const alice = await register('alice')
    const res = await app.fetch(
      new Request('http://localhost/', { headers: { Cookie: alice, 'HX-Request': 'true' } }),
      ctx.env,
    )
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).not.toContain('<!doctype html>')
    expect(body).toContain('id="feed"')

    const full = await get('/', alice)
    expect(full.text).toContain('<!doctype html>')
    expect(full.text).toContain('id="app"')
  })
})