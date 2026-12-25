import type { SessionUser } from './auth'

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Inner HTML for the #auth container; reused as the HTMX swap fragment. */
export function authAreaHtml(user: SessionUser | null, error?: string): string {
  if (user) {
    const initial = escapeHtml(user.username.charAt(0).toUpperCase())
    return `
      <div class="profile">
        <span class="avatar" aria-hidden="true">${initial}</span>
        <div>
          <p class="profile-name">@${escapeHtml(user.username)}</p>
          <p class="profile-sub">You&rsquo;re logged in</p>
        </div>
      </div>
      <form class="logout-form" hx-post="/logout" hx-target="#auth" hx-swap="innerHTML">
        <button class="btn btn-danger-outline" type="submit">Log out</button>
      </form>`
  }
  return `
    ${error ? `<p class="alert" role="alert">${escapeHtml(error)}</p>` : ''}
    <section class="auth-section">
      <h2>Register</h2>
      <form hx-post="/register" hx-target="#auth" hx-swap="innerHTML">
        <label class="field"><span>Username</span><input name="username" required autocomplete="username" /></label>
        <label class="field"><span>Password</span><input name="password" type="password" required autocomplete="new-password" /></label>
        <button class="btn btn-primary" type="submit">Register</button>
      </form>
    </section>
    <section class="auth-section">
      <h2>Log in</h2>
      <form hx-post="/login" hx-target="#auth" hx-swap="innerHTML">
        <label class="field"><span>Username</span><input name="username" required autocomplete="username" /></label>
        <label class="field"><span>Password</span><input name="password" type="password" required autocomplete="current-password" /></label>
        <button class="btn btn-primary" type="submit">Log in</button>
      </form>
    </section>`
}

const styles = `
  :root {
    color-scheme: dark;
    --bg: #000;
    --border: #2f3336;
    --text: #e7e9ea;
    --muted: #a7b0b8;
    --accent: #1d9bf0;
    --danger: #f4212e;
    --danger-soft: #ffa8ae;
    --like: #f91880;
    --repost: #00ba7c;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }
  a { color: inherit; }
  ::selection { background: var(--accent); color: #fff; }
  .shell { max-width: 440px; margin: 0 auto; padding: clamp(2.5rem, 8vh, 5rem) 1rem 3rem; }
  .logo {
    width: 56px; height: 56px; border-radius: 16px;
    background: var(--text); color: #000;
    display: grid; place-items: center;
    font-size: 2rem; font-weight: 800; line-height: 1;
  }
  h1 { font-size: 2rem; font-weight: 800; letter-spacing: -0.02em; margin: 1.25rem 0 0; }
  .tagline { color: var(--muted); margin: 0.5rem 0 0; }
  .card {
    border: 1px solid var(--border); border-radius: 16px;
    padding: 1.5rem; margin-top: 2rem; background: #000;
  }
  @media (prefers-reduced-motion: no-preference) {
    .card { animation: rise 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
  }
  .auth-section + .auth-section { border-top: 1px solid var(--border); margin-top: 1.75rem; padding-top: 1.75rem; }
  h2 { font-size: 1.25rem; font-weight: 700; margin: 0 0 1rem; }
  form { display: grid; gap: 0.75rem; margin: 0; }
  .field { display: grid; gap: 0.375rem; }
  .field span { color: var(--muted); font-size: 0.875rem; font-weight: 500; }
  .field input, .field textarea {
    width: 100%; padding: 0.75rem 1rem;
    background: transparent; color: var(--text);
    border: 1px solid var(--border); border-radius: 12px;
    font: inherit; caret-color: var(--accent);
  }
  .field input:focus, .field textarea:focus { border-color: var(--accent); outline: 2px solid rgba(29, 155, 240, 0.35); outline-offset: 0; }
  .btn {
    font: inherit; font-size: 0.9375rem; font-weight: 700;
    border-radius: 999px; padding: 0.75rem 1.5rem;
    cursor: pointer; border: 1px solid transparent;
  }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .btn-primary { background: var(--text); color: #0f1419; width: 100%; margin-top: 0.25rem; }
  .btn-primary:hover { background: #d7dbdc; }
  .btn-primary:active { transform: scale(0.99); }
  .btn-accent { background: var(--accent); color: #fff; }
  .btn-accent:hover { background: #1a8cd8; }
  .btn-outline { background: transparent; color: var(--text); border-color: var(--border); }
  .btn-outline:hover { background: rgba(231, 233, 234, 0.1); }
  .btn-danger-outline { background: transparent; color: var(--danger-soft); border-color: var(--border); width: 100%; }
  .btn-danger-outline:hover { background: rgba(244, 33, 46, 0.12); border-color: rgba(244, 33, 46, 0.45); }
  .btn-sm { padding: 0.375rem 1rem; font-size: 0.875rem; width: auto; }
  .alert {
    border: 1px solid rgba(244, 33, 46, 0.45);
    background: rgba(244, 33, 46, 0.12);
    color: var(--danger-soft);
    border-radius: 12px; padding: 0.75rem 1rem; margin: 0 0 1.25rem;
    font-weight: 500;
  }
  .profile { display: flex; align-items: center; gap: 0.75rem; }
  .avatar {
    width: 48px; height: 48px; border-radius: 999px; flex: none;
    background: var(--accent); color: #fff; overflow: hidden;
    display: grid; place-items: center;
    font-size: 1.25rem; font-weight: 800; text-decoration: none;
  }
  .avatar.sm { width: 40px; height: 40px; font-size: 1rem; }
  .avatar.lg { width: 88px; height: 88px; font-size: 2.25rem; }
  .avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .profile-name { font-size: 1.0625rem; font-weight: 700; margin: 0; }
  .profile-sub { color: var(--muted); margin: 0; font-size: 0.875rem; }
  .logout-form { margin-top: 1.5rem; }
  footer { color: var(--muted); font-size: 0.8125rem; margin-top: 1.5rem; text-align: center; }

  /* App shell */
  .app-wrap { max-width: 600px; margin: 0 auto; border-left: 1px solid var(--border); border-right: 1px solid var(--border); min-height: 100vh; }
  .topbar {
    position: sticky; top: 0; z-index: 10;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0.75rem 1rem; background: var(--bg);
    border-bottom: 1px solid var(--border);
  }
  .brand-mini { font-size: 1.375rem; font-weight: 800; text-decoration: none; line-height: 1; }
  .nav { display: flex; align-items: center; gap: 1rem; }
  .nav-link { color: var(--text); text-decoration: none; font-weight: 600; font-size: 0.9375rem; }
  .nav-link:hover { color: var(--accent); }
  .inline-form { display: inline-grid; gap: 0; }
  .muted { color: var(--muted); }
  .empty { padding: 2.5rem 1rem; color: var(--muted); text-align: center; }
  .section-title { font-size: 1.25rem; font-weight: 800; margin: 0; padding: 1rem 1rem 0.5rem; }
  .back-link { display: inline-block; padding: 0.75rem 1rem; color: var(--accent); text-decoration: none; font-weight: 600; }

  /* Composer */
  .composer { padding: 1rem; border-bottom: 1px solid var(--border); display: grid; gap: 0.5rem; }
  .composer textarea {
    width: 100%; background: transparent; border: none; resize: vertical;
    color: var(--text); font: inherit; font-size: 1.125rem; min-height: 3.5rem;
    caret-color: var(--accent);
  }
  .composer textarea:focus { outline: none; }
  .composer textarea::placeholder { color: var(--muted); }
  .composer-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; border-top: 1px solid var(--border); padding-top: 0.75rem; }
  .composer-row input[type="file"] { color: var(--muted); font-size: 0.8125rem; max-width: 65%; }

  /* Posts */
  .post { padding: 1rem; border-bottom: 1px solid var(--border); }
  .post-head { display: flex; align-items: center; gap: 0.75rem; }
  .post-author { font-weight: 700; text-decoration: none; }
  .post-author:hover { text-decoration: underline; }
  .post-meta { color: var(--muted); font-size: 0.875rem; }
  .post-content { margin: 0.5rem 0 0.75rem; white-space: pre-wrap; word-break: break-word; }
  .post-image { width: 100%; border: 1px solid var(--border); border-radius: 16px; margin-bottom: 0.75rem; display: block; }
  .post-actions { display: flex; justify-content: space-between; max-width: 425px; }
  .action-btn, .action-link {
    display: inline-flex; align-items: center; gap: 0.375rem;
    background: none; border: none; padding: 0.375rem 0.5rem; margin: -0.375rem -0.5rem;
    color: var(--muted); font: inherit; font-size: 0.8125rem; font-variant-numeric: tabular-nums;
    cursor: pointer; border-radius: 999px; text-decoration: none;
  }
  .action-btn:hover, .action-link:hover { color: var(--accent); }
  .action-btn:focus-visible, .action-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .action-btn.active-like { color: var(--like); }
  .action-btn.active-like svg { fill: currentColor; }
  .action-btn.active-repost { color: var(--repost); }
  .action-btn svg, .action-link svg { width: 18px; height: 18px; flex: none; }

  /* Comments */
  .comment { padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); }
  .comment-form { display: flex; gap: 0.75rem; align-items: center; padding: 0 1rem 1rem; }
  .comment-form input {
    flex: 1; padding: 0.625rem 1rem; border-radius: 999px;
    background: transparent; border: 1px solid var(--border); color: var(--text); font: inherit;
    caret-color: var(--accent);
  }
  .comment-form input:focus { border-color: var(--accent); outline: 2px solid rgba(29, 155, 240, 0.35); }

  /* Profile */
  .profile-page-head { padding: 1rem; border-bottom: 1px solid var(--border); }
  .profile-display-name { font-size: 1.375rem; font-weight: 800; margin: 0.75rem 0 0; }
  .profile-bio { margin: 0.5rem 0 0; white-space: pre-wrap; word-break: break-word; }
  .profile-counts { margin-top: 0.75rem; color: var(--muted); font-size: 0.9375rem; }
  .profile-counts strong { color: var(--text); }
  .profile-actions { margin-top: 1rem; display: flex; justify-content: flex-end; }
  .edit-profile { margin-top: 1rem; border-top: 1px solid var(--border); padding-top: 1rem; }
  .user-row { display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); text-decoration: none; }
  .user-row:hover { background: rgba(231, 233, 234, 0.03); }
`

const HEAD_BEFORE_STYLE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
`

/** Logged-out landing page with the auth card. */
export function landingHtml(): string {
  return `${HEAD_BEFORE_STYLE}  <title>x-clone</title>
  <script src="https://unpkg.com/htmx.org@4.0.2/dist/htmx.min.js"></script>
  <style>${styles}</style>
</head>
<body>
  <main class="shell">
    <div class="logo" aria-hidden="true">x</div>
    <h1>x-clone</h1>
    <p class="tagline">Post, follow, and see what&rsquo;s happening.</p>
    <div id="auth" class="card">${authAreaHtml(null)}</div>
    <footer>Hono + HTMX on Cloudflare Workers</footer>
  </main>
</body>
</html>`
}

/** Full-page shell for logged-in app pages (feed, post, profile). */
export function layoutHtml(title: string, user: SessionUser, body: string): string {
  return `${HEAD_BEFORE_STYLE}  <title>${escapeHtml(title)} · x-clone</title>
  <script src="https://unpkg.com/htmx.org@4.0.2/dist/htmx.min.js"></script>
  <style>${styles}</style>
</head>
<body>
  <div class="app-wrap">
    <header class="topbar">
      <a class="brand-mini" href="/" hx-get="/" hx-target="#app" hx-swap="innerHTML" hx-push-url="true" aria-label="x-clone home">x</a>
      <nav class="nav">
        <a class="nav-link" href="/" hx-get="/" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">Home</a>
        <a class="nav-link" href="/users/${escapeHtml(user.username)}" hx-get="/users/${escapeHtml(user.username)}" hx-target="#app" hx-swap="innerHTML" hx-push-url="true">@${escapeHtml(user.username)}</a>
        <form class="inline-form" method="post" action="/logout">
          <button class="btn btn-outline btn-sm" type="submit">Log out</button>
        </form>
      </nav>
    </header>
    <main id="app">${body}</main>
  </div>
</body>
</html>`
}