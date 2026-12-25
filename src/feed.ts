import type { CommentRow, EnrichedPost, PublicUser } from './db'
import { escapeHtml } from './pages'

export interface AuthorLike {
  username: string
  display_name: string | null
  avatar_key: string | null
}

export function avatarHtml(author: AuthorLike, size: '' | 'sm' | 'lg' = 'sm'): string {
  const cls = size ? `avatar ${size}` : 'avatar'
  const href = `/users/${escapeHtml(author.username)}`
  if (author.avatar_key) {
    return `<a class="${cls}" href="${href}" hx-get="${href}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true"><img src="/media/${escapeHtml(author.avatar_key)}" alt="" /></a>`
  }
  const initial = escapeHtml((author.display_name || author.username).charAt(0).toUpperCase())
  return `<a class="${cls}" href="${href}" hx-get="${href}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true" aria-hidden="true">${initial}</a>`
}

function formatTime(createdAt: string): string {
  return createdAt.replace('T', ' ').slice(0, 16)
}

const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`

const commentIcon = icon(
  '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
)
const heartIcon = icon(
  '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
)
const repostIcon = icon(
  '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
)

export function likeButtonHtml(post: EnrichedPost): string {
  return `<button class="action-btn${post.liked ? ' active-like' : ''}" type="button" hx-post="/posts/${post.id}/like" hx-target="#like-${post.id}" hx-swap="innerHTML" aria-pressed="${post.liked}" aria-label="Like">${heartIcon}<span>${post.like_count}</span></button>`
}

export function repostButtonHtml(post: EnrichedPost): string {
  return `<button class="action-btn${post.reposted ? ' active-repost' : ''}" type="button" hx-post="/posts/${post.id}/repost" hx-target="#repost-${post.id}" hx-swap="innerHTML" aria-pressed="${post.reposted}" aria-label="Repost">${repostIcon}<span>${post.repost_count}</span></button>`
}

export function postArticleHtml(post: EnrichedPost): string {
  return `
<article class="post" id="post-${post.id}">
  <div class="post-head">
    ${avatarHtml(post)}
    <div>
      <a class="post-author" href="/users/${escapeHtml(post.username)}" hx-get="/users/${escapeHtml(post.username)}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">${escapeHtml(post.display_name || post.username)}</a>
      <span class="post-meta">@${escapeHtml(post.username)} &middot; ${formatTime(post.created_at)}</span>
    </div>
  </div>
  ${post.content ? `<p class="post-content">${escapeHtml(post.content)}</p>` : ''}
  ${post.image_key ? `<img class="post-image" src="/media/${escapeHtml(post.image_key)}" alt="Post image" loading="lazy" />` : ''}
  <div class="post-actions">
    <a class="action-link" href="/posts/${post.id}" hx-get="/posts/${post.id}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true" aria-label="Comments">${commentIcon}<span>${post.comment_count}</span></a>
    <span id="like-${post.id}">${likeButtonHtml(post)}</span>
    <span id="repost-${post.id}">${repostButtonHtml(post)}</span>
  </div>
</article>`
}

export function commentHtml(comment: CommentRow): string {
  return `
<article class="comment">
  <div class="post-head">
    ${avatarHtml(comment)}
    <div>
      <a class="post-author" href="/users/${escapeHtml(comment.username)}" hx-get="/users/${escapeHtml(comment.username)}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">${escapeHtml(comment.display_name || comment.username)}</a>
      <span class="post-meta">@${escapeHtml(comment.username)} &middot; ${formatTime(comment.created_at)}</span>
    </div>
  </div>
  <p class="post-content">${escapeHtml(comment.content)}</p>
</article>`
}

export function composerHtml(): string {
  return `
<form class="composer" hx-post="/posts" hx-target="#feed" hx-swap="afterbegin" enctype="multipart/form-data">
  <textarea name="content" maxlength="280" placeholder="What's happening?" aria-label="Post content"></textarea>
  <div class="composer-row">
    <input type="file" name="image" accept="image/*" aria-label="Image" />
    <button class="btn btn-accent btn-sm" type="submit">Post</button>
  </div>
</form>`
}

export function followButtonHtml(username: string, following: boolean): string {
  return `<button class="btn ${following ? 'btn-outline' : 'btn-accent'} btn-sm" type="button" hx-post="/users/${escapeHtml(username)}/follow" hx-target="#follow-btn" hx-swap="innerHTML" aria-pressed="${following}">${following ? 'Following' : 'Follow'}</button>`
}

export function userRowHtml(user: PublicUser): string {
  return `
<a class="user-row" href="/users/${escapeHtml(user.username)}" hx-get="/users/${escapeHtml(user.username)}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">
  ${avatarHtml(user)}
  <span><strong>${escapeHtml(user.display_name || user.username)}</strong> <span class="muted">@${escapeHtml(user.username)}</span></span>
</a>`
}

export interface ProfileHeaderOptions {
  viewerId: number | null
  isFollowing: boolean
  followers: number
  following: number
}

export function profileHeaderHtml(profile: PublicUser, opts: ProfileHeaderOptions): string {
  const isSelf = opts.viewerId !== null && opts.viewerId === profile.id
  return `
  <div class="profile-page-head">
    ${avatarHtml(profile, 'lg')}
    <p class="profile-display-name">${escapeHtml(profile.display_name || profile.username)}</p>
    <p class="post-meta">@${escapeHtml(profile.username)}</p>
    ${profile.bio ? `<p class="profile-bio">${escapeHtml(profile.bio)}</p>` : ''}
    <p class="profile-counts"><strong>${opts.following}</strong> Following &middot; <strong>${opts.followers}</strong> Followers</p>
    ${
      isSelf
        ? `
    <form class="edit-profile" hx-post="/profile" hx-target="#profile-header" hx-swap="innerHTML" enctype="multipart/form-data">
      <label class="field"><span>Display name</span><input name="display_name" maxlength="50" value="${escapeHtml(profile.display_name || '')}" /></label>
      <label class="field"><span>Bio</span><textarea name="bio" maxlength="160" rows="2">${escapeHtml(profile.bio || '')}</textarea></label>
      <label class="field"><span>Avatar</span><input type="file" name="avatar" accept="image/*" /></label>
      <button class="btn btn-outline btn-sm" type="submit">Save profile</button>
    </form>`
        : opts.viewerId !== null
          ? `<div class="profile-actions"><span id="follow-btn">${followButtonHtml(profile.username, opts.isFollowing)}</span></div>`
          : ''
    }
  </div>`
}