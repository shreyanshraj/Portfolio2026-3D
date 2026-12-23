import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { createServer } from 'vite'

// The normal build (port 4173) has the real write-ups in src/writeups/, and the
// first test checks it against whatever is published there right now.
// The e2e build (port 4174) has only the fixtures in tests/fixtures/writeups/:
// one published write-up for the cab project, at /projects/e2e-fixture.
const E2E = 'http://localhost:4174/'
const LINK = 'Read the technical write-up'

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

// Loads a module through Vite, so import.meta.glob and the TypeScript work.
async function withSource<T>(load: (vite: Awaited<ReturnType<typeof createServer>>) => Promise<T>): Promise<T> {
  const vite = await createServer({ appType: 'custom', mode: 'production', server: { middlewareMode: true }, logLevel: 'error' })
  try {
    return await load(vite)
  } finally {
    await vite.close()
  }
}

interface Expected {
  name: string
  slug: string | null // the published write-up's slug, or null for no link
}

// What the production build should show: each project, and its published
// write-up if it has one. Also every write-up's slug, published or not.
async function expectedFromSource(): Promise<{ projects: Expected[]; drafts: string[] }> {
  return withSource(async (vite) => {
    const { PROJECTS } = await vite.ssrLoadModule('/src/content.ts')
    const { WRITEUPS, writeupFor } = await vite.ssrLoadModule('/src/writeups.ts')
    const projects = PROJECTS.map((p: { id: string; name: string }) => ({ name: p.name, slug: writeupFor(p.id)?.slug ?? null }))
    const drafts = WRITEUPS.filter((w: { published: boolean }) => !w.published).map((w: { slug: string }) => w.slug)
    return { projects, drafts }
  })
}

async function openProjects(page: Page, base = './') {
  await page.goto(`${base}?start=now&time=morning`)
  await expect(page.getByText('Click anything in the room.')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'MacBook' }).click()
  await page.getByRole('button', { name: 'See projects' }).click()
  await expect(page.locator('.project-panel')).toBeVisible()
}

test('the panel links exactly the published write-ups, and only they get a page', async ({ page }) => {
  const { projects, drafts } = await expectedFromSource()
  await openProjects(page)
  for (const { name, slug } of projects) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    const link = page.getByRole('link', { name: LINK })
    if (slug) await expect(link, `${name} links its write-up`).toHaveAttribute('href', `/projects/${slug}`)
    else await expect(link, `${name} has no published write-up`).toHaveCount(0)
  }
  // a published write-up has its prerendered page; a draft has none
  // (vite preview answers a missing file with index.html, so check the markup)
  for (const { slug } of projects) {
    if (!slug) continue
    const res = await page.request.get(`./projects/${slug}.html`)
    expect(await res.text(), `${slug}.html`).toContain('class="writeup"')
  }
  for (const slug of drafts) {
    const res = await page.request.get(`./projects/${slug}.html`)
    expect(await res.text(), `draft ${slug} has no page`).not.toContain('class="writeup"')
  }
})

test('a published write-up gets a panel link that opens it in the same tab', async ({ page }) => {
  await openProjects(page, E2E)
  // the e2e build has no write-up for the food bank app, only the cab fixture
  await page.getByRole('button', { name: 'Food bank app', exact: true }).click()
  await expect(page.getByRole('link', { name: LINK })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cab trajectory visualization', exact: true }).click()
  const link = page.getByRole('link', { name: LINK })
  await expect(link).toHaveAttribute('href', '/projects/e2e-fixture')
  await expect(link).not.toHaveAttribute('target', /.*/)
  await link.click()
  await expect(page).toHaveURL(`${E2E}projects/e2e-fixture`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cab trajectory visualization' })).toBeVisible()
  // the browser's Back button returns to the room, with the panel open on the same project
  await page.goBack()
  await expect(page).toHaveURL(`${E2E}?start=now&time=morning#projects/cab`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cab trajectory visualization' })).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('canvas')).toBeVisible()
  // and so does the page's own "Back to the room" link
  await page.getByRole('link', { name: LINK }).click()
  await page.getByRole('link', { name: 'Back to the room' }).first().click()
  await expect(page).toHaveURL(`${E2E}#projects/cab`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cab trajectory visualization' })).toBeVisible({ timeout: 20_000 })
  // closing the panel takes the hash back off the URL
  await page.getByRole('button', { name: 'Back to the room' }).click()
  await expect(page).toHaveURL(E2E)
})

test.describe('the prerendered write-up page', () => {
  test.use({ javaScriptEnabled: false })
  test('renders without the room', async ({ page }) => {
    await page.goto(`${E2E}projects/e2e-fixture`)
    await expect(page).toHaveTitle('Cab trajectory visualization · Technical write-up · Shreyansh Raj')
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1, name: 'Cab trajectory visualization' })).toBeVisible()
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /^Test fixture/)
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.locator('script[type="module"]')).toHaveCount(0)
    // the facts strip: role, stack and the project's GitHub link
    await expect(page.locator('.writeup-facts')).toContainText('Test fixture role')
    await expect(page.locator('.writeup-facts')).toContainText('Pandas, D3.js')
    await expect(page.getByRole('link', { name: 'View on GitHub' })).toBeVisible()
    // "On this page" links to each ## heading
    const toc = page.getByRole('navigation', { name: 'On this page' })
    await toc.getByRole('link', { name: 'Second section' }).click()
    await expect(page).toHaveURL(/#second-section$/)
    await expect(page.locator('h2#second-section')).toBeInViewport()
    await expect(page.locator('.writeup-todo')).toHaveCount(1)
    // nothing scrolls sideways, on phones included
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(scroll).toBeLessThanOrEqual(client)
    await expect(page.getByRole('link', { name: 'Back to the room' }).first()).toHaveAttribute('href', '../#projects/cab')
    // the tab shows the project's own icon, and it's served
    const icon = page.locator('link[rel="icon"]')
    await expect(icon).toHaveAttribute('href', '../favicons/cab.svg')
    const iconRes = await page.request.get(`${E2E}favicons/cab.svg`)
    expect(iconRes.headers()['content-type']).toContain('image/svg+xml')
    // with JavaScript off, "Get in touch" is a plain email link
    await expect(page.getByRole('link', { name: 'Get in touch' })).toHaveAttribute('href', /^mailto:/)
  })
})

// The static page's small inline script highlights the section being read.
test('"On this page" highlights the section being read', async ({ page }) => {
  await page.goto(`${E2E}projects/e2e-fixture`)
  const toc = page.getByRole('navigation', { name: 'On this page' })
  const current = toc.locator('a[aria-current="location"]')
  await expect(current).toHaveCount(0) // still on the hero, above every section
  for (const [id, name] of [['first-section', 'First section'], ['second-section', 'Second section'], ['third-section', 'Third section']]) {
    await page.locator(`h2#${id}`).evaluate((h) => h.scrollIntoView())
    await expect(current).toHaveText(name)
    await expect(current).toHaveCount(1)
  }
  // scrolling back up moves it back
  await page.locator('h2#first-section').evaluate((h) => h.scrollIntoView())
  await expect(current).toHaveText('First section')
})

// The static page loads the site's contact form on the first click, and it sends.
test('"Get in touch" on a write-up opens the contact form, which sends', async ({ page }) => {
  let sent
  await page.route('https://formspree.io/**', async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
  })
  await page.goto(`${E2E}projects/e2e-fixture`)
  const button = page.getByRole('link', { name: 'Get in touch' })
  const dialog = page.getByRole('dialog', { name: 'Get in touch' })
  await button.click()
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(`${E2E}projects/e2e-fixture`) // no email app, no navigation
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button).toBeFocused()
  // opens again, and sends like the room's form
  await button.click()
  await page.getByLabel('Your name').fill('Test Visitor')
  await page.getByLabel('Your email').fill('visitor@example.com')
  await page.getByLabel('Message').fill('Hello from a write-up!')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('Message sent.')).toBeVisible()
  expect(sent).toMatchObject({ name: 'Test Visitor', email: 'visitor@example.com', message: 'Hello from a write-up!' })
})

// toMeta and parseWriteUps, loaded through Vite so import.meta.glob works.
test.describe('write-up frontmatter checks', () => {
  // Playwright needs the fixtures argument destructured, even when it's unused
  // eslint-disable-next-line no-empty-pattern
  test('a bad project or a duplicate slug throws, naming the file', async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'no browser involved; once is enough')
    await withSource(async (vite) => {
      const { toMeta, parseWriteUps } = await vite.ssrLoadModule('/src/writeups.ts')
      const good = { project: 'pantry', slug: 'food-bank-app', published: 'false', summary: 'A summary.' }
      expect(toMeta(good, 'good.md')).toEqual({ project: 'pantry', slug: 'food-bank-app', published: false, summary: 'A summary.' })
      expect(() => toMeta({ ...good, project: 'pantryy' }, 'food-bank-app.md')).toThrow(
        'food-bank-app.md: "project: pantryy" is not a project id in src/content.ts'
      )
      expect(() => toMeta({ ...good, slug: 'Food Bank App' }, 'a.md')).toThrow(/a\.md: "slug: Food Bank App"/)
      expect(() => toMeta({ ...good, published: 'yes' }, 'a.md')).toThrow(/a\.md: "published" must be exactly true or false/)
      const file = (slug: string, project = 'pantry') =>
        `---\nproject: ${project}\nslug: ${slug}\npublished: false\nsummary: S.\n---\n\n## One\n`
      expect(() => parseWriteUps({ './writeups/a.md': file('same'), './writeups/b.md': file('same', 'cab') })).toThrow(
        'b.md: slug "same" is already used by a.md'
      )
    })
  })
})
