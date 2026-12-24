import type { SessionUser } from './auth'

function escapeHtml(value: string): string {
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
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }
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
  .field input {
    width: 100%; padding: 0.75rem 1rem;
    background: transparent; color: var(--text);
    border: 1px solid var(--border); border-radius: 12px;
    font: inherit; caret-color: var(--accent);
  }
  .field input:focus { border-color: var(--accent); outline: 2px solid rgba(29, 155, 240, 0.35); outline-offset: 0; }
  .btn {
    font: inherit; font-size: 0.9375rem; font-weight: 700;
    border-radius: 999px; padding: 0.75rem 1.5rem;
    cursor: pointer; border: 1px solid transparent;
  }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .btn-primary { background: var(--text); color: #0f1419; width: 100%; margin-top: 0.25rem; }
  .btn-primary:hover { background: #d7dbdc; }
  .btn-primary:active { transform: scale(0.99); }
  .btn-danger-outline { background: transparent; color: var(--danger-soft); border-color: var(--border); width: 100%; }
  .btn-danger-outline:hover { background: rgba(244, 33, 46, 0.12); border-color: rgba(244, 33, 46, 0.45); }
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
    background: var(--accent); color: #fff;
    display: grid; place-items: center;
    font-size: 1.25rem; font-weight: 800;
  }
  .profile-name { font-size: 1.0625rem; font-weight: 700; margin: 0; }
  .profile-sub { color: var(--muted); margin: 0; font-size: 0.875rem; }
  .logout-form { margin-top: 1.5rem; }
  footer { color: var(--muted); font-size: 0.8125rem; margin-top: 1.5rem; text-align: center; }
`

export function homeHtml(user: SessionUser | null): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>x-clone</title>
  <script src="https://unpkg.com/htmx.org@4.0.2/dist/htmx.min.js"></script>
  <style>${styles}</style>
</head>
<body>
  <main class="shell">
    <div class="logo" aria-hidden="true">x</div>
    <h1>x-clone</h1>
    <p class="tagline">Post, follow, and see what&rsquo;s happening.</p>
    <div id="auth" class="card">${authAreaHtml(user)}</div>
    <footer>Hono + HTMX on Cloudflare Workers</footer>
  </main>
</body>
</html>`
}