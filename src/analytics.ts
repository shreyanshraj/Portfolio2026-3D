// Click tracking with GoatCounter (cookie-free, no personal data).
// Only runs on the live site: needs VITE_GOATCOUNTER_CODE, and never runs in
// local dev or the inline preview build.
// This is the only file that talks to GoatCounter. Event details are ids and
// slugs from the code, never anything a visitor typed.
const CODE: string | undefined = import.meta.env.VITE_GOATCOUNTER_CODE
const ON = Boolean(CODE) && import.meta.env.PROD && import.meta.env.MODE !== 'inline'

// Endpoints go through our own domain (see vercel.json) so fewer ad blockers drop them.
const ENDPOINT = '/gc/count'
const SCRIPT = '/gc/count.js'

interface GcEvent {
  path: string
  title: string
}

declare global {
  interface Window {
    goatcounter?: { count?: (vars: { path: string; title: string; event: boolean }) => void }
  }
}

let queued: GcEvent[] = []

export function startAnalytics() {
  if (!ON || document.querySelector('script[data-goatcounter]')) return
  const s = document.createElement('script')
  s.async = true
  s.src = SCRIPT
  s.dataset.goatcounter = ENDPOINT
  s.onload = () => {
    queued.forEach(send)
    queued = []
  }
  document.head.appendChild(s)
}

function send(e: GcEvent) {
  window.goatcounter?.count?.({ path: e.path, title: e.title, event: true })
}

// track('object-open', 'laptop') -> event path "object-open/laptop"
export function track(name: string, detail?: string) {
  if (!ON) return
  const e = { path: detail ? `${name}/${detail}` : name, title: name }
  if (window.goatcounter?.count) send(e)
  else queued.push(e)
}
