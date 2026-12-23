// A separate build entry (see vite.config.js) for the static write-up pages,
// which load no other JavaScript. Their inline script loads this file on the
// first click of a "Get in touch" link ([data-contact]); it opens the contact
// form for that click, and handles every later click itself.
import { openContactPanel } from './contactOnDemand'
import { startAnalytics } from './analytics'

startAnalytics()

const from = (link: Element) => `writeup/${link.getAttribute('data-contact') ?? ''}`

document.addEventListener('click', (e) => {
  const link = e.target instanceof Element ? e.target.closest('[data-contact]') : null
  if (!link) return
  e.preventDefault()
  openContactPanel(from(link))
})

// the click that loaded this file
const first = document.querySelector('[data-contact-loading]')
if (first) {
  first.removeAttribute('data-contact-loading')
  openContactPanel(from(first))
}
