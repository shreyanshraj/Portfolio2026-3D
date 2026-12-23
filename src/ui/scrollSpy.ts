// Highlights the "On this page" link for the section being read, by setting
// aria-current="location" on it (styled in styles.css).
//
// The write-up page calls this in the app, and scripts/prerender-writeups.mjs
// copies its source into each static page as a small inline script, since those
// pages load no other JavaScript. So it must stay self-contained: no imports and
// nothing from outside the function body.
export function startScrollSpy(): () => void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.writeup-toc a[href^="#"]'))
  const pairs: { link: HTMLAnchorElement; heading: HTMLElement }[] = []
  for (const link of links) {
    const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)))
    if (heading) pairs.push({ link, heading })
  }
  if (pairs.length === 0) return () => {}

  let frame = 0
  const update = () => {
    frame = 0
    // The current section is the last one whose heading has passed this line,
    // a quarter of the way down the screen.
    const line = window.innerHeight * 0.25
    let current = -1
    pairs.forEach(({ heading }, i) => {
      if (heading.getBoundingClientRect().top <= line) current = i
    })
    // At the very bottom, the last section counts as read even when it's too
    // short for its heading to reach the line.
    const root = document.documentElement
    if (current >= 0 && window.innerHeight + window.scrollY >= root.scrollHeight - 2) current = pairs.length - 1
    pairs.forEach(({ link }, i) => {
      if (i === current) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }

  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  update()
  return () => {
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    if (frame) cancelAnimationFrame(frame)
  }
}
