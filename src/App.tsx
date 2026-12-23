import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Bubble } from './ui/Bubble'
import type { BubbleAction } from './ui/Bubble'
import { Resume } from './ui/Resume'
import { ContactPanel } from './ui/ContactPanel'
import { OBJECTS, ROLES } from './content'
import type { ObjectId, ProjectId } from './content'
import type { View } from './scene/Experience'
import { initialPhase, phaseAt } from './clock'
import { toggleRadio, isPlaying } from './audio/radio'
import { track } from './analytics'
import { projectFromHash, projectsHash } from './roomLink'

// Which side of the object its speech bubble opens on.
// (The window has none: clicking it opens or closes it instead.)
const BUBBLE_SIDE: Partial<Record<ObjectId, 'left' | 'right'>> = { raj: 'right', laptop: 'right', coffee: 'right', books: 'right', medals: 'right', tv: 'left', door: 'left', showPoster: 'left', gamePoster: 'right' }

// The 3D scene is split out so the résumé view never downloads three.js.
const Experience = lazy(() => import('./scene/Experience'))
// Write-up pages (with the write-ups' text and the Markdown renderer) load only
// on /projects/<slug>.
const WriteUpRoute = lazy(() => import('./ui/WriteUp').then((m) => ({ default: m.WriteUpRoute })))
// The project panel (with its illustrations and which write-ups are published)
// loads separately too, prefetched once the room is up (see Home).
const loadProjectPanel = () => import('./ui/ProjectPanel')
const ProjectPanel = lazy(() => loadProjectPanel().then((m) => ({ default: m.ProjectPanel })))

// Checked before the 3D code is downloaded: some locked-down or older machines
// have WebGL turned off, and three.js can't draw anything without it.
function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

// If the room can't be shown (no WebGL, a model that failed to load, a crash
// in the scene), visitors get a short note and the résumé instead of a blank page.
function RoomFallback({ onContact }: { onContact: () => void }) {
  return (
    <div className="room-fallback" role="alert">
      <h1>The room didn't load on this device.</h1>
      <p>Everything in it is also on the résumé page.</p>
      <p className="room-fallback-actions">
        <a className="btn btn-solid" href="#resume">
          Read the résumé
        </a>
        <button className="btn" onClick={onContact}>
          Get in touch
        </button>
      </p>
    </div>
  )
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error('The 3D room failed to load:', error)
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

type Route = { kind: 'room' } | { kind: 'resume' } | { kind: 'writeup'; slug: string }

// /projects/<slug> is a write-up; otherwise the hash picks the room or the résumé.
function parseRoute(pathname: string, hash: string): Route {
  const m = /\/projects\/([^/]+)\/?$/.exec(pathname)
  if (m) {
    let slug = m[1]
    try {
      slug = decodeURIComponent(slug)
    } catch {
      // a malformed %-escape: keep it as typed, and it simply won't match a slug
    }
    return { kind: 'writeup', slug }
  }
  return hash === '#resume' ? { kind: 'resume' } : { kind: 'room' }
}

function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash)
      track('view', window.location.hash.slice(1) || 'room')
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return parseRoute(window.location.pathname, hash)
}


// The room's mood follows the visitor's clock, re-checked every minute.
function usePhase() {
  const [phase, setPhase] = useState(initialPhase)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('time')) return // forced for testing
    const id = setInterval(() => setPhase(phaseAt()), 60_000)
    return () => clearInterval(id)
  }, [])
  return phase
}

function useNarrow() {
  const q = '(max-width: 760px)'
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}

// "Open to ___ roles", typing each role out, pausing, then erasing it for the
// next. Screen readers get the full list once; reduced motion shows all three.
function RoleTicker() {
  const reduce = useMemo(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      return false
    }
  }, [])
  const [i, setI] = useState(0)
  const [n, setN] = useState(0) // characters shown
  const [erasing, setErasing] = useState(false)
  const word = ROLES[i]
  useEffect(() => {
    if (reduce) return
    let t: ReturnType<typeof setTimeout>
    if (!erasing && n < word.length) t = setTimeout(() => setN(n + 1), 70)
    else if (!erasing) t = setTimeout(() => setErasing(true), 1900)
    else if (n > 0) t = setTimeout(() => setN(n - 1), 35)
    else
      t = setTimeout(() => {
        setErasing(false)
        setI((i + 1) % ROLES.length)
      }, 250)
    return () => clearTimeout(t)
  }, [n, erasing, word, i, reduce])

  const all = ROLES.join(', ').replace(/, ([^,]*)$/, ' and $1')
  if (reduce) return <p className="roles">Open to {all} roles</p>
  return (
    <p className="roles">
      <span className="sr-only">Open to {all} roles</span>
      <span aria-hidden="true">
        Open to <span className="role-word">{word.slice(0, n)}</span>
        <span className="caret" /> roles
      </span>
    </p>
  )
}

export default function App() {
  const route = useRoute()
  switch (route.kind) {
    case 'room':
      return <Home />
    case 'resume':
      return <Resume />
    case 'writeup':
      return (
        <Suspense fallback={null}>
          <WriteUpRoute slug={route.slug} />
        </Suspense>
      )
    default: {
      const unhandled: never = route
      throw new Error(`Unknown route: ${JSON.stringify(unhandled)}`)
    }
  }
}

function Home() {
  const narrow = useNarrow()
  const backdrop = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<ObjectId | null>(null)
  // read by pick() without making it a new function on every click
  const pickedRef = useRef(picked)
  useEffect(() => {
    pickedRef.current = picked
  }, [picked])
  // Arriving at /#projects/<id> (e.g. "Back to the room" on a write-up) opens
  // the projects panel on that project, without the opening light-up again.
  const [startProject] = useState(() => projectFromHash(window.location.hash))
  const [view, setView] = useState<View>(startProject ? 'projects' : 'room')
  const [project, setProject] = useState<ProjectId>(startProject ?? 'pantry')
  const [contactOpen, setContactOpen] = useState(false)
  const [failed, setFailed] = useState(() => !hasWebGL())
  const onSceneError = useCallback(() => setFailed(true), [])
  const phase = usePhase()
  // ?start=now skips the opening light-up (handy while developing)
  const instant = startProject !== null || new URLSearchParams(window.location.search).get('start') === 'now'

  // Keep the URL at /#projects/<id> while the panel is open, so the browser's
  // Back button from a write-up returns to the same project. replaceState adds
  // no history entries. Other hashes (such as #room) are left alone.
  useEffect(() => {
    const { hash, pathname, search } = window.location
    if (view === 'projects') {
      if (hash !== projectsHash(project)) history.replaceState(history.state, '', projectsHash(project))
    } else if (projectFromHash(hash)) {
      history.replaceState(history.state, '', pathname + search)
    }
  }, [view, project])
  // and a #projects/<id> typed or linked while here opens that project too
  useEffect(() => {
    const on = () => {
      const id = projectFromHash(window.location.hash)
      if (!id) return
      setPicked(null)
      setProject(id)
      setView('projects')
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    document.title = 'Shreyansh Raj'
  }, [])

  // Fetch the project panel's code once the room is idle, so "See projects"
  // opens it without a wait. (Arriving at #projects/<id> loads it right away.)
  useEffect(() => {
    const prefetch = () => void loadProjectPanel()
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetch, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const t = setTimeout(prefetch, 2000)
    return () => clearTimeout(t)
  }, [])

  // hotspot buttons always open; clicking the object itself again closes it
  // The window has no bubble: a click opens or closes it. That choice holds
  // until the time of day next changes, then the window follows the clock again.
  const [windowOpen, setWindowOpen] = useState<boolean | null>(null)
  useEffect(() => setWindowOpen(null), [phase])
  // The record player plays an original lo-fi loop. It only ever starts from a
  // click (browsers require that for sound) and stops on a second click.
  const [musicOn, setMusicOn] = useState(false)
  // leaving the room (e.g. for the résumé page) stops the music
  useEffect(
    () => () => {
      if (isPlaying()) toggleRadio()
    },
    []
  )
  const pick = useCallback(
    (id: ObjectId, open?: boolean) => {
      // toggleRadio() must run right here in the click handler, not in an
      // effect, or the browser blocks the audio
      if (id === 'record') {
        const playing = toggleRadio()
        setMusicOn(playing)
        if (playing) track('music-play')
        return
      }
      if (OBJECTS[id]?.toggle) {
        setWindowOpen((w) => !(w ?? phase !== 'night'))
        track('window-toggle')
        return
      }
      // only count an open, not the second click that closes it
      if (pickedRef.current !== id || open) track('object-open', id)
      setPicked((p) => (p === id && !open ? null : id))
    },
    [phase]
  )
  const close = useCallback(() => setPicked(null), [])
  const openContact = useCallback(() => {
    setContactOpen(true)
    track('contact-open')
  }, [])
  const action = useCallback(
    (a: BubbleAction) => {
      if (a.kind === 'message') {
        setPicked(null)
        openContact()
      }
      if (a.kind === 'projects') {
        if (a.project) setProject(a.project)
        setPicked(null)
        setView('projects')
        track('projects-open')
      }
    },
    [openContact]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (contactOpen) setContactOpen(false)
      else if (picked) setPicked(null)
      else if (view === 'projects') setView('room')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, view, contactOpen])

  return (
    <div ref={backdrop} className={`home${view === 'projects' ? ' in-projects' : ''}`} data-phase={phase}>
      <header className="top">
        <div className="identity">
          <a className="name" href="#room">
            Shreyansh Raj
          </a>
          <RoleTicker />
        </div>
        <span className="top-actions">
          <button className="btn top-link" onClick={openContact}>
            Get in touch
          </button>
          <a className="btn top-link" href="#resume">
            Just the résumé
          </a>
        </span>
      </header>

      <div className="stage">
        {failed ? (
          <RoomFallback onContact={openContact} />
        ) : (
          <SceneBoundary onError={onSceneError}>
            <Suspense fallback={<p className="loading">Setting up the room</p>}>
              <Experience
                view={view}
                picked={picked}
                onPick={pick}
                onClose={close}
                backdropRef={backdrop}
                overlayRef={overlay}
                narrow={narrow}
                phase={phase}
                instant={instant}
                windowOpen={windowOpen}
                musicOn={musicOn}
              />
            </Suspense>
          </SceneBoundary>
        )}
      </div>

      <div ref={overlay} className="overlay">
        {view === 'room' &&
          !failed &&
          // Object.keys is typed string[]; these are the literal keys of OBJECTS
          (Object.keys(OBJECTS) as ObjectId[]).map((id) => (
            <div key={id} className="anchor" data-anchor={id}>
              <button
                className={`spot${picked === id ? ' is-lit' : ''}`}
                aria-label={OBJECTS[id].byPhase?.[phase]?.label ?? OBJECTS[id].label}
                aria-pressed={id === 'record' ? musicOn : OBJECTS[id].toggle ? (windowOpen ?? phase !== 'night') : picked === id}
                onClick={() => pick(id, true)}
              />
            </div>
          ))}
        {view === 'room' && picked && !narrow && !failed && (
          <div className="anchor" data-anchor={picked}>
            <div className={`bubble-anchor side-${BUBBLE_SIDE[picked]}`}>
              <Bubble id={picked} phase={phase} onAction={action} onClose={close} />
            </div>
          </div>
        )}
      </div>

      {view === 'room' && !picked && !failed && <p className="hint">Click anything in the room.</p>}

      {view === 'room' && picked && narrow && (
        <div className="sheet">
          <Bubble id={picked} phase={phase} onAction={action} onClose={close} />
        </div>
      )}

      {view === 'projects' && (
        <Suspense fallback={null}>
          <ProjectPanel current={project} onChoose={setProject} onBack={() => setView('room')} />
        </Suspense>
      )}

      {contactOpen && <ContactPanel onClose={() => setContactOpen(false)} />}

      <p className="sr-only" aria-live="polite">
        {picked ? `${OBJECTS[picked].label} selected` : ''}
      </p>
    </div>
  )
}
