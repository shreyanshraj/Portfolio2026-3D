import { isValidElement, useEffect } from 'react'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CONTACT, PROJECTS, RESUME } from '../content'
import { slugify, writeupBySlug } from '../writeups'
import { draftsAllowed } from '../drafts'
import type { WriteUp as WriteUpData } from '../writeups'
import { PROJECT_ART } from './ProjectArt'
import { startScrollSpy } from './scrollSpy'
import { projectsHash } from '../roomLink'

// A project's technical write-up, from its Markdown file in src/writeups/.
// The app shows it at /projects/<slug>. scripts/prerender-writeups.mjs also
// renders it to a static dist/projects/<slug>.html (no JavaScript), like the
// résumé, with roomHref '../'.

// "Get in touch" opens the site's contact form. Its href is only the fallback
// for visitors without JavaScript: an email link, or the room (which has the form).
const EMAIL = CONTACT.find((c) => c.href.startsWith('mailto:'))?.href

// In the app: load the form on demand. On the static pages there's no React to
// run this; their inline script handles data-contact links instead (see
// scripts/prerender-writeups.mjs and src/contactEntry.ts).
function openContact(e: React.MouseEvent, project: string) {
  e.preventDefault()
  void import('../contactOnDemand').then((m) => m.openContactPanel(`writeup/${project}`))
}

// Each project's browser-tab icon, in public/favicons/ (relative to the site
// root). The prerender points the static page's <link rel="icon"> at it.
export function projectFaviconPath(id: string): string {
  return `favicons/${id}.svg`
}

// In the app: show the project's icon in the tab while the page is open, and
// put the site's icon back on the way out. The new icon is resolved against the
// site icon's own URL, so it works at any base path.
function useProjectFavicon(id: string | undefined) {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!id || !link) return
    const site = link.href
    link.href = new URL(projectFaviconPath(id), site).href
    return () => {
      link.href = site
    }
  }, [id])
}

export function writeUpTitle(projectName: string): string {
  return `${projectName} · Technical write-up · ${RESUME.name}`
}

function textFrom(x: unknown): string {
  if (typeof x === 'string' || typeof x === 'number' || typeof x === 'bigint') return String(x)
  if (Array.isArray(x)) return x.map(textFrom).join('')
  if (isValidElement(x)) {
    const props: unknown = x.props
    if (typeof props === 'object' && props !== null && 'children' in props) return textFrom(props.children)
  }
  return ''
}

// The plain text inside rendered children, e.g. a heading with **bold** in it.
export function textOf(node: ReactNode): string {
  return textFrom(node)
}

const markdown: Components = {
  h2: ({ node: _node, children, ...rest }) => (
    <h2 {...rest} id={slugify(textOf(children))}>
      {children}
    </h2>
  ),
  // "[Fill in: …]" placeholders look unfinished. Only drafts have them, and
  // drafts only show in the local preview (npm run dev, ?draft=1).
  p: ({ node: _node, children, ...rest }) =>
    textOf(children).trimStart().startsWith('[Fill in') ? (
      <p {...rest} className="writeup-todo">
        {children}
      </p>
    ) : (
      <p {...rest}>{children}</p>
    ),
}

interface WriteUpProps {
  writeUp: WriteUpData
  roomHref?: string
}

export function WriteUp({ writeUp, roomHref = '/' }: WriteUpProps) {
  const project = PROJECTS.find((p) => p.id === writeUp.project)
  const name = project?.name
  useEffect(() => {
    if (!name) return
    document.title = writeUpTitle(name)
    window.scrollTo(0, 0)
  }, [name])
  useProjectFavicon(project?.id)
  // highlight the "On this page" link for the section being read
  useEffect(() => startScrollSpy(), [writeUp.slug])
  // toMeta already checked the id, so this only guards against a future change
  if (!project) return <WriteUpNotFound roomHref={roomHref} />

  const Art = PROJECT_ART[project.id]
  // back to the room with the projects panel open on this project
  const backHref = `${roomHref}${projectsHash(project.id)}`
  const status = writeUp.status ?? project.status
  return (
    <div className="writeup">
      <header className="writeup-bar">
        <a href={backHref}>Back to the room</a>
        <span className="writeup-by">{RESUME.name}</span>
      </header>
      <main>
        <section className="writeup-hero">
          <div className="writeup-hero-inner">
            <div className="writeup-intro">
              <p className="writeup-kicker">Project write-up</p>
              <h1>{project.name}</h1>
              <p className="writeup-summary">{writeUp.summary}</p>
            </div>
            {Art && (
              <div className="project-screen writeup-art">
                <Art />
              </div>
            )}
          </div>
        </section>

        <dl className="writeup-facts">
          {writeUp.role && (
            <div>
              <dt>Role</dt>
              <dd>{writeUp.role}</dd>
            </div>
          )}
          <div>
            <dt>Built with</dt>
            <dd>{project.stack}</dd>
          </div>
          {status && (
            <div>
              <dt>Status</dt>
              <dd>{status}</dd>
            </div>
          )}
          {project.link && (
            <div>
              <dt>Code</dt>
              <dd>
                <a href={project.link} target="_blank" rel="noreferrer">
                  View on GitHub
                </a>
              </dd>
            </div>
          )}
        </dl>

        <div className="writeup-body">
          {writeUp.headings.length > 0 && (
            <nav aria-label="On this page" className="writeup-toc">
              <p className="writeup-toc-title">On this page</p>
              <ul>
                {writeUp.headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`}>{h.text}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <article className="writeup-article">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>
              {writeUp.body}
            </ReactMarkdown>
          </article>
        </div>
      </main>
      <footer className="writeup-foot">
        <a className="btn" href={backHref}>
          Back to the room
        </a>
        <a className="btn btn-solid" href={EMAIL ?? backHref} data-contact={project.id} onClick={(e) => openContact(e, project.id)}>
          Get in touch
        </a>
      </footer>
    </div>
  )
}

export function WriteUpNotFound({ roomHref = '/' }: { roomHref?: string }) {
  useEffect(() => {
    document.title = `Write-up not found · ${RESUME.name}`
  }, [])
  return (
    <div className="writeup">
      <header className="writeup-bar">
        <a href={roomHref}>Back to the room</a>
        <span className="writeup-by">{RESUME.name}</span>
      </header>
      <main className="writeup-missing">
        <h1>That write-up isn't here</h1>
        <p>It may have moved, or it isn't published yet.</p>
        <p>
          <a className="btn btn-solid" href={roomHref}>
            Back to the room
          </a>
        </p>
      </main>
    </div>
  )
}

// The /projects/<slug> route. The lookup is here, not in App, so the write-ups'
// text loads with this page instead of in the room's main bundle.
export function WriteUpRoute({ slug }: { slug: string }) {
  const writeUp = writeupBySlug(slug, { drafts: draftsAllowed() })
  return writeUp ? <WriteUp writeUp={writeUp} /> : <WriteUpNotFound />
}
