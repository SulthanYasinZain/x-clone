import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'x-clone',
    compatibilityDate: '2026-12-17',
    entrypoint,
    env: {
      // Twitter/X clone storage (local bindings; no IDs needed locally):
      DB: bindings.d1(), // users, posts, likes, follows
      KV: bindings.kv(), // sessions, cache
      MEDIA: bindings.r2(), // uploaded media / avatars
    }
  }
})
