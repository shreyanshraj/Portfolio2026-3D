import { useEffect } from 'react'
import { PROJECTS } from '../content'
import type { ProjectId } from '../content'
import { track } from '../analytics'
import { writeupFor } from '../writeups'
import { draftsAllowed } from '../drafts'
import { PROJECT_ART } from './ProjectArt'

// The inline preview build is a single page, so it can't serve /projects/<slug>.
// Like the résumé's PDF button, the write-up link is left out there.
const WRITEUP_LINKS = import.meta.env.MODE !== 'inline'

// Sits beside the zoomed-in laptop.
interface ProjectPanelProps {
  current: ProjectId
  onChoose: (id: ProjectId) => void
  onBack: () => void
}

export function ProjectPanel({ current, onChoose, onBack }: ProjectPanelProps) {
  const p = PROJECTS.find((x) => x.id === current) ?? PROJECTS[0]
  const Art = PROJECT_ART[p.id]
  // with ?draft=1 in npm run dev, drafts get a link too, marked as a draft
  const writeUp = WRITEUP_LINKS ? writeupFor(p.id, { drafts: draftsAllowed() }) : null
  // counts the first project shown and each one chosen after it
  useEffect(() => track('project-view', p.id), [p.id])
  return (
    <section className="project-panel" aria-labelledby="project-name">
      <button className="btn" onClick={onBack}>
        Back to the room
      </button>
      {Art && (
        <div className="project-screen">
          <Art />
        </div>
      )}
      <h1 id="project-name">{p.name}</h1>
      <p className="project-summary">{p.summary}</p>
      {writeUp && (
        <a
          className="btn"
          href={`/projects/${writeUp.slug}${writeUp.published ? '' : '?draft=1'}`}
          onClick={() => track('writeup-open', p.id)}
        >
          Read the technical write-up{!writeUp.published && ' (draft)'}
        </a>
      )}
      <p className="project-stack">Built with {p.stack}</p>
      {p.status && <p className="project-stack">{p.status}</p>}
      {p.link && (
        <p className="project-stack">
          <a href={p.link} target="_blank" rel="noreferrer" onClick={() => track('project-github', p.id)}>
            View the code on GitHub
          </a>
        </p>
      )}
      <nav aria-label="Projects" className="project-list">
        {PROJECTS.map((x) => (
          <button key={x.id} className="proj-row" aria-pressed={x.id === p.id} onClick={() => onChoose(x.id)}>
            {x.name}
          </button>
        ))}
      </nav>
    </section>
  )
}
