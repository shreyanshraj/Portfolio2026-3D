// Opens the site's "Get in touch" form (ContactPanel) over any page that isn't
// the room, in its own small React root. The write-up page uses it: through a
// dynamic import in the app, and through src/contactEntry.ts on the static
// pages, which load no other JavaScript.
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { ContactPanel } from './ui/ContactPanel'
import { track } from './analytics'

let open: { root: Root; host: HTMLElement; onKey: (e: KeyboardEvent) => void } | null = null

function close() {
  if (!open) return
  const { root, host, onKey } = open
  open = null
  document.removeEventListener('keydown', onKey)
  // unmount after the click or keypress that closed it has finished
  queueMicrotask(() => {
    root.unmount()
    host.remove()
  })
}

// `from` is where it was opened, for analytics (e.g. "writeup/pantry").
export function openContactPanel(from: string) {
  if (open) return
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  // in the room, App closes the panel on Escape; here, this does
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  document.addEventListener('keydown', onKey)
  open = { root, host, onKey }
  root.render(<ContactPanel onClose={close} />)
  track('contact-open', from)
}
