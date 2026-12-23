// Renders each published write-up (src/writeups/*.md) to dist/projects/<slug>.html
// as plain HTML, like prerender-resume.mjs does for the résumé: no JavaScript,
// so the page loads fast and search engines and link previews can read it.
// Runs after `vite build` (see the build script in package.json).
//
// Loading src/writeups.ts checks every file's frontmatter, so a bad field (an
// unknown project, a duplicate slug) stops the build here, naming the file.
//
// Optional: an output folder (default dist) and PRERENDER_MODE (default
// production). The e2e tests use `PRERENDER_MODE=e2e ... dist-e2e`, which adds
// the published fixture in tests/fixtures/writeups/.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const SITE = 'https://shreyanshraj.com/'
const outDir = process.argv[2] ?? 'dist'
const mode = process.env.PRERENDER_MODE ?? 'production'
const dist = new URL(`../${outDir}/`, import.meta.url)

const vite = await createServer({
  appType: 'custom',
  mode,
  server: { middlewareMode: true },
  logLevel: 'error',
  define: { 'import.meta.env.BASE_URL': JSON.stringify('./') },
})
let pages
let scrollSpy
try {
  const { WRITEUPS } = await vite.ssrLoadModule('/src/writeups.ts')
  const { WriteUp, writeUpTitle, projectFaviconPath } = await vite.ssrLoadModule('/src/ui/WriteUp.tsx')
  const { PROJECTS } = await vite.ssrLoadModule('/src/content.ts')
  const { startScrollSpy } = await vite.ssrLoadModule('/src/ui/scrollSpy.ts')
  // The pages load no other JavaScript, so the "On this page" highlighter goes
  // in as a small inline script, from the same function the app uses.
  scrollSpy = `(${startScrollSpy.toString()})()`
  if (/__vite|import\(|require\(|<\/script/i.test(scrollSpy)) {
    throw new Error('src/ui/scrollSpy.ts must stay self-contained to be inlined')
  }
  pages = WRITEUPS.filter((w) => w.published).map((w) => ({
    writeUp: w,
    title: writeUpTitle(PROJECTS.find((p) => p.id === w.project).name),
    favicon: projectFaviconPath(w.project),
    // the page sits one folder down, at /projects/<slug>
    body: renderToStaticMarkup(createElement(WriteUp, { writeUp: w, roomHref: '../' })),
  }))
} catch (e) {
  console.error(`prerender-writeups: ${e instanceof Error ? e.message : e}`)
  process.exitCode = 1
} finally {
  await vite.close()
}
if (!pages) process.exit()

// "Get in touch" opens the site's contact form. The pages load no app
// JavaScript, so this small inline script loads the form's bundle (the
// `contact` entry in vite.config.js, src/contactEntry.ts) on the first click.
// Until then the link is a plain email link, which is also what visitors
// without JavaScript get, and what it falls back to if the bundle won't load.
const contactBundle = readdirSync(new URL('assets/', dist)).filter((f) => /^contact-[\w-]+\.js$/.test(f))
if (contactBundle.length !== 1) throw new Error(`prerender-writeups: expected one assets/contact-*.js, found ${contactBundle.length}`)
const contactLoader = `(function () {
  var loading = false
  document.addEventListener('click', function (e) {
    var link = e.target instanceof Element ? e.target.closest('[data-contact]') : null
    if (!link || loading) return
    e.preventDefault()
    loading = true
    link.setAttribute('data-contact-loading', '')
    var s = document.createElement('script')
    s.type = 'module'
    s.src = '../assets/${contactBundle[0]}'
    s.onerror = function () {
      link.removeAttribute('data-contact-loading')
      location.href = link.getAttribute('href')
    }
    document.head.appendChild(s)
  })
})()`

const escape = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const template = readFileSync(new URL('index.html', dist), 'utf8')
const projectsDir = new URL('projects/', dist)
if (pages.length) mkdirSync(projectsDir, { recursive: true })

for (const { writeUp, title, body, favicon } of pages) {
  const url = `${SITE}projects/${writeUp.slug}`
  // the project's own tab icon, if public/favicons/ has one; otherwise the site's
  const hasIcon = existsSync(new URL(favicon, dist))
  if (!hasIcon) console.log(`prerender-writeups: no ${favicon} for ${writeUp.file}, using the site icon`)
  const description = writeUp.summary
  const html = template
    .replace(/<script type="module"[^>]*><\/script>\s*/g, '') // no JS needed
    .replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
    .replace(/<noscript>[\s\S]*?<\/noscript>\s*/g, '')
    // the build's links are relative to the site root ('./assets/…'); this
    // page is one folder down
    .replace(/(\s(?:href|src)=")\.\//g, '$1../')
    .replace(/(<link rel="icon" href=")[^"]*/, (m, start) => (hasIcon ? `${start}../${favicon}` : m))
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${escape(description)}`)
    .replace(/(<meta property="og:type" content=")[^"]*/, '$1article')
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${escape(title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${escape(description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
    .replace('</body>', `<script>${scrollSpy}</script>\n    <script>${contactLoader}</script>\n  </body>`)

  if (!html.includes('class="writeup"')) throw new Error(`prerender-writeups: ${writeUp.file}: write-up markup was not inserted`)
  writeFileSync(new URL(`${writeUp.slug}.html`, projectsDir), html)
}

// Like the résumé check: every published write-up must have produced its page.
for (const { writeUp } of pages) {
  const file = new URL(`${writeUp.slug}.html`, projectsDir)
  if (!existsSync(file)) throw new Error(`prerender-writeups: ${writeUp.file} did not produce ${outDir}/projects/${writeUp.slug}.html`)
  console.log(`prerendered ${outDir}/projects/${writeUp.slug}.html`)
}
if (!pages.length) console.log('prerender-writeups: no published write-ups')
