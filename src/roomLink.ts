// The room's URL while the projects panel is open: /#projects/<id>. The room
// keeps it up to date, and a write-up's "Back to the room" links use it, so
// coming back from a write-up reopens the panel on the same project.
import { isProjectId } from './content'
import type { ProjectId } from './content'

export function projectsHash(id: ProjectId): string {
  return `#projects/${id}`
}

// The project in a #projects/<id> hash, or null for any other hash.
export function projectFromHash(hash: string): ProjectId | null {
  const m = /^#projects\/([^/]+)$/.exec(hash)
  return m && isProjectId(m[1]) ? m[1] : null
}
