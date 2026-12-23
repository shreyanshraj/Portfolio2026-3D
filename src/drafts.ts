// Kept apart from src/writeups.ts, which carries every write-up's full text, so
// the room's main bundle can check for drafts without loading the write-ups.
// Drafts (published: false) show only in `npm run dev` with ?draft=1 in the URL:
// the draft page at /projects/<slug>?draft=1, and its link in the project panel.
// DEV is a build-time constant, so a production build never shows them. The
// window check keeps this safe in the prerender, which runs outside a browser.
export function draftsAllowed(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('draft')
}
