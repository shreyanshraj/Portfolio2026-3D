// Technical write-ups: one Markdown file per project in src/writeups/, with a
// small frontmatter block on top (see the README's "Project write-ups").
// Everything is checked when the module loads, so a typo in a file fails the
// build's prerender step with the file named, instead of quietly dropping a page.
import { isProjectId } from './content'
import type { ProjectId } from './content'

export type { ProjectId }

export interface WriteUpMeta {
  project: ProjectId
  slug: string
  published: boolean
  summary: string
  role?: string
  status?: string
}

export interface WriteUp extends WriteUpMeta {
  body: string // the Markdown after the frontmatter
  headings: { id: string; text: string }[] // the ## headings, for "On this page"
  file: string // source path, for error messages
}

const KNOWN_FIELDS = new Set(['project', 'slug', 'published', 'summary', 'role', 'status'])
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

// The `---` block at the very top, one `key: value` per line. Blank lines and
// `#` comments are skipped. Values are plain strings: no quotes, lists or nesting.
export function splitFrontmatter(raw: string, file = 'write-up'): { fields: Record<string, string>; body: string } {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text)
  if (!m) throw new Error(`${file}: must start with a frontmatter block between two "---" lines`)
  const fields: Record<string, string> = {}
  for (const [i, line] of m[1].split('\n').entries()) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const colon = t.indexOf(':')
    if (colon < 1) throw new Error(`${file}: frontmatter line ${i + 2} should be "key: value", got "${t}"`)
    const key = t.slice(0, colon).trim()
    if (key in fields) throw new Error(`${file}: "${key}" appears twice in the frontmatter`)
    fields[key] = t.slice(colon + 1).trim()
  }
  return { fields, body: text.slice(m[0].length) }
}

export function toMeta(fields: Record<string, string>, file: string): WriteUpMeta {
  // a declaration (not an arrow in a const) so `never` narrows after each check
  function fail(problem: string): never {
    throw new Error(`${file}: ${problem}`)
  }
  for (const key of Object.keys(fields)) {
    if (!KNOWN_FIELDS.has(key)) fail(`unknown frontmatter field "${key}" (known: ${[...KNOWN_FIELDS].join(', ')})`)
  }
  const { project, slug, published, summary, role, status } = fields
  if (!project) fail('"project" is missing')
  if (!isProjectId(project)) fail(`"project: ${project}" is not a project id in src/content.ts`)
  if (!slug) fail('"slug" is missing')
  if (!SLUG.test(slug)) fail(`"slug: ${slug}" must be lowercase letters, digits and single hyphens`)
  if (published !== 'true' && published !== 'false') fail(`"published" must be exactly true or false, got "${published ?? ''}"`)
  if (!summary) fail('"summary" is missing')
  return {
    project,
    slug,
    published: published === 'true',
    summary,
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  }
}

// Heading text to an id: lowercase, spaces to hyphens, everything else dropped.
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

// The "## " headings (not "###"), skipping fenced code. Inline Markdown such as
// **bold**, `code` and [links](url) is reduced to its text, matching what the
// page renders, so the ids line up with the h2s the page gives ids to.
export function headingsOf(body: string): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = []
  let fenced = false
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    if (fenced) continue
    const m = /^## +(.+?)\s*#*\s*$/.exec(line)
    if (!m) continue
    const text = m[1]
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .trim()
    out.push({ id: slugify(text), text })
  }
  return out
}

// Parses every file and checks the rules that span files.
export function parseWriteUps(files: Record<string, string>): WriteUp[] {
  const all = Object.entries(files)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, raw]): WriteUp => {
      const file = path.split('/').pop() ?? path
      const { fields, body } = splitFrontmatter(raw, file)
      return { ...toMeta(fields, file), body, headings: headingsOf(body), file }
    })
  const bySlug = new Map<string, string>()
  const byProject = new Map<ProjectId, string>()
  for (const w of all) {
    const other = bySlug.get(w.slug)
    if (other) throw new Error(`${w.file}: slug "${w.slug}" is already used by ${other}`)
    bySlug.set(w.slug, w.file)
    if (!w.published) continue
    const same = byProject.get(w.project)
    if (same) throw new Error(`${w.file}: ${same} is already the published write-up for "${w.project}"`)
    byProject.set(w.project, w.file)
  }
  return all
}

const files = import.meta.glob<string>('./writeups/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

// The e2e test build (vite build --mode e2e) uses the test fixtures instead of
// the real write-ups, so the tests don't depend on what's published. In every
// other build MODE is replaced with a constant and this branch is dropped.
const fixtures =
  import.meta.env.MODE === 'e2e'
    ? import.meta.glob<string>('../tests/fixtures/writeups/*.md', { query: '?raw', import: 'default', eager: true })
    : null

// Every file, published or not.
export const WRITEUPS: readonly WriteUp[] = parseWriteUps(fixtures ?? files)

interface LookupOptions {
  drafts?: boolean // also return unpublished write-ups (dev-only draft preview)
}

export function writeupFor(project: ProjectId, opts: LookupOptions = {}): WriteUp | null {
  // a published one wins over a draft for the same project
  const matches = WRITEUPS.filter((w) => w.project === project && (w.published || opts.drafts))
  return matches.find((w) => w.published) ?? matches[0] ?? null
}

export function writeupBySlug(slug: string, opts: LookupOptions = {}): WriteUp | null {
  return WRITEUPS.find((w) => w.slug === slug && (w.published || opts.drafts)) ?? null
}
