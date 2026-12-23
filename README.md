# shreyanshraj.com: the room

A small isometric room on a Tempe morning. When the page loads, the sun rises
and a beam of light comes through the glass door. Visitors click things in the
room to learn about Raj. There's also a plain résumé view at `#resume` that
never loads the 3D code, and the same résumé as static HTML at `/resume`
for search engines and visitors without JavaScript.

If the room can't be shown (WebGL turned off, a model that fails to load, a
crash in the scene), visitors see a short note with links to the résumé and
the contact form instead of a blank page.

Built with React, TypeScript, Vite, three.js and React Three Fiber.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (plus the prerendered dist/resume.html
                 # and dist/projects/<slug>.html for published write-ups)
npm run build:inline  # same site with the models bundled into the JS (dist-inline/),
                      # for hosts that won't serve .glb files
npm run typecheck  # TypeScript (tsc --noEmit)
npm run lint     # ESLint
npm test         # Playwright smoke tests against a production build
```

Before the first `npm test`, run `npx playwright install chromium` once.

## Tests and deploys

`tests/smoke.spec.ts` checks, on a desktop and a phone screen size: the room
loads and a bubble opens, the fallback appears without WebGL or when a model
fails to load, `#resume` renders, `resume.html` reads fine with JavaScript off,
and the contact form posts to Formspree (the request is intercepted, so nothing
is sent).

`tests/writeups.spec.ts` checks the project write-ups: the panel links exactly
the write-ups that are published in `src/writeups/` (whichever those are), and
only they get a page; a published write-up's link opens it in the same tab, and its
page renders without the room; and a bad `project` or a duplicate `slug`
throws, naming the file. The link and page tests use a fixture in
`tests/fixtures/writeups/`, built in place of the real write-ups by a second
build, `vite build --mode e2e` into `dist-e2e/` on port 4174, which Playwright
starts alongside the normal one.

`.github/workflows/ci.yml` runs the type check, lint and the tests on every
push and pull request.

## Hosting (Vercel + Cloudflare DNS)

Vercel builds and deploys from Git: `main` goes to production, and every other
branch and pull request gets a preview URL. `vercel.json` sets the build
(`npm run build`, output `dist/`), turns on clean URLs (so the static résumé
is at `/resume`, and `/resume.html` redirects there), caches the hashed
`assets/` files for a year and the models and clips for a day.

The domain's DNS is on Cloudflare and points at Vercel. Keep those records
"DNS only" (grey cloud) so Vercel can issue and renew the HTTPS certificate.

## Link previews and search

`index.html` has the Open Graph and Twitter tags, the favicon
(`public/favicon.svg`, `public/apple-touch-icon.png`) and a preview image
(`public/og-image.png`, a 1200×630 screenshot of the room). `public/robots.txt`
and `public/sitemap.xml` list the room and `/resume`. The absolute URLs in
these files assume the site is at https://shreyanshraj.com/; change them, and
`SITE` in `scripts/prerender-resume.mjs` and `scripts/prerender-writeups.mjs`,
if it lives elsewhere. When you publish a write-up, add its `/projects/<slug>`
URL to `public/sitemap.xml`.

## Performance

Phones and machines with 4 or fewer CPU cores render at up to 1.5× pixel
density (instead of 2×) with a 1024px shadow map (instead of 2048px). This is
decided once on load in `src/scene/Experience.tsx`.

## Time of day

The room follows the visitor's local clock:

| Hours | Mood |
|---|---|
| 5:00 to 11:00 | Morning: low gold sun through the door |
| 11:00 to 16:00 | Day: bright, high sun |
| 16:00 to 18:00 | Evening: long orange light, floor lamp on |
| 18:00 to 5:00 | Night: moonlight, stars, lamp and TV glowing, string lights on the patio; Raj has logged off and the laptop sleeps |

The clock is checked every minute, and the room fades across if the mood
changes while someone has the page open. While developing, `?time=night` (or
`morning`, `day`, `evening`) forces a mood and `?start=now` skips the opening
light-up. Moods are tuned in `src/scene/timeOfDay.ts`.

## Contact form

"Get in touch" (in the header, and in the glass door's bubble) opens a small
form. Messages are posted to the Formspree form set as `CONTACT_FORM.endpoint`
in `src/content.ts`, which emails them to you. Set the endpoint to `null` and
Send opens the visitor's email app with their message filled in instead.

## Analytics

Two free, cookie-free tools that collect no personal data, so there's no
cookie banner:

- **Vercel Web Analytics**: visits, referrers, countries and devices. Turn it
  on in the project's Analytics tab on Vercel. `<Analytics />` is rendered in
  `src/main.tsx`, only in the production build (not in dev or the inline build).
- **GoatCounter**: what visitors do in the room. All of it is in
  `src/analytics.ts`; the rest of the app only calls `track(name, detail)`.

GoatCounter only runs when `VITE_GOATCOUNTER_CODE` is set at build time (in
Vercel: Project Settings, Environment Variables, Production only), and never
in `npm run dev` or `npm run build:inline`. The dashboard is at
`https://<code>.goatcounter.com`.

Events (the detail is always an id from the code, never anything a visitor typed):

| Event path | When |
|---|---|
| `view/<hash>` | the hash route changes (`view/resume`, `view/room`) |
| `object-open/<id>` | a bubble opens (e.g. `object-open/laptop`) |
| `window-toggle` | the window is opened or closed |
| `music-play` | the record player starts |
| `projects-open` | "See projects" (or "See the app") opens the projects panel |
| `project-view/<id>` | a project is shown in the panel, including the first one |
| `project-github/<id>` | a project's GitHub link is clicked |
| `writeup-open/<id>` | a project's "Read the technical write-up" link is clicked |
| `resume-download` | the résumé's Download PDF link is clicked |
| `contact-open` | the contact panel opens (header, the glass door's bubble, or the fallback) |
| `contact-sent` | a message is sent (or the email-app fallback opens) |
| `email-copy` | the email address is copied |

GoatCounter's script and endpoint go through our own domain (`/gc/count.js`
and `/gc/count`, rewrites in `vercel.json`) so fewer ad blockers drop them.
Rewrites can't read environment variables, so **the GoatCounter code is also
written in `vercel.json`** (`https://<code>.goatcounter.com/count`): change it
there too if the code changes.

Check after deploying: GoatCounter tells visitors apart by IP address, and the
proxy can hide it. If the dashboard shows almost every visit as the same
visitor, or no countries, remove the `/gc/count` rewrite from `vercel.json`
and set `ENDPOINT` in `src/analytics.ts` to
`https://<code>.goatcounter.com/count`, keeping only the script rewrite.

## Résumé PDF

The "Download PDF" button on `#resume` serves `public/resume/Shreyansh_Raj_Resume.pdf`.
Replace that file to update it; keep the same name or change `PDF_URL` in
`src/ui/Resume.tsx`.

## Project write-ups

Each project can have a technical write-up at `/projects/<slug>`, e.g.
`shreyanshraj.com/projects/food-bank-app`. They're Markdown files in
`src/writeups/`, one per project, named after the slug. Each starts with a
frontmatter block:

```md
---
project: pantry
slug: food-bank-app
published: false
role: Sole developer
status: Preparing App Store and Google Play release
summary: A mobile app for a food pantry organization. QR check-in cut each check-in from about 20 seconds to under 3.
---
```

| Field | Meaning |
|---|---|
| `project` | Which project it's about: an `id` from `PROJECTS` in `src/content.ts` (`pantry`, `cab`, `migration`, `cctv`). Required. |
| `slug` | The URL: `/projects/<slug>`. Lowercase letters, digits and hyphens. Required. |
| `published` | `true` or `false`. Required. |
| `summary` | The line under the title, and the page's description in search results and link previews. Required. |
| `role` | Shown as "Role" in the facts strip. Optional. |
| `status` | Shown as "Status". Optional; falls back to the project's `status` in `content.ts`. |

One `key: value` per line, with no quotes; lines starting with `#` are comments.
"Built with" and the GitHub link come from the project in `content.ts`, and the
illustration from `src/ui/ProjectArt.tsx`.

**`published: true` is what makes it appear.** Only then does `npm run build`
write `dist/projects/<slug>.html` and the project panel show "Read the technical
write-up". Like the résumé, the page is static HTML with no 3D room. Its only
JavaScript is a small inline script (`src/ui/scrollSpy.ts`, copied in by the
prerender) that highlights the "On this page" link for the section being read;
with JavaScript off, the list still works as plain links. Each project can have
one published write-up.

The write-up opens in the same tab. While the projects panel is open, the room's
URL is `/#projects/<id>` (see `src/roomLink.ts`), and the write-up's "Back to the
room" links go there. So Back, or either link, reopens the panel on the same
project, without the opening light-up.

"Get in touch" on a write-up opens the same contact form as the room. The static
page loads it only on the first click: a small inline script loads the
`contact` bundle (`src/contactEntry.ts`, a second entry in `vite.config.js`).
Until then, and for visitors without JavaScript, the button is a plain email
link.

**A bad field fails the build**, with the file named: an unknown `project`, a
missing or badly formed `slug`, `published` that isn't exactly `true` or
`false`, a missing `summary`, an unknown field, two files with the same slug, or
two published write-ups for one project. For example:

```
prerender-writeups: food-bank-app.md: "project: pantryy" is not a project id in src/content.ts
```

**To preview a draft**, run `npm run dev` and open
`http://localhost:5173/projects/<slug>?draft=1`. To click through from the room
instead, open `http://localhost:5173/?draft=1`: the project panel then links
drafts too, as "Read the technical write-up (draft)". Without `?draft=1`, or in
any production build, an unpublished write-up has no link and its page shows
"That write-up isn't here".
`[Fill in: …]` paragraphs show with a dashed border so they're easy to spot.

**Each project page has its own tab icon**, from `public/favicons/<project>.svg`
(64×64, in the site icon's style). A write-up whose project has no icon there
uses the site icon (`public/favicon.svg`), and the build says so.

**`##` headings become the "On this page" list**, each linking to its section
(`###` headings don't appear in it). Write the body in ordinary Markdown,
including tables, task lists and fenced code. Raw HTML isn't rendered.

The page layout is `src/ui/WriteUp.tsx`, the parsing and checks are
`src/writeups.ts`, and the prerender is `scripts/prerender-writeups.mjs`. The
inline build (`npm run build:inline`) can't serve other pages, so it leaves the
link out.

## Where things live

| What you want to change | File |
|---|---|
| Any text a visitor reads (bubbles, projects, contact links, the whole résumé page) | `src/content.ts` |
| The résumé page layout (its text is `RESUME` in `src/content.ts`) | `src/ui/Resume.tsx` |
| Furniture placement, the room, the door | `src/scene/Room.tsx` |
| Light-up timing, sunbeam, the gold light on a clicked object | `src/scene/Lighting.tsx` |
| Colours and light levels for each time of day | `src/scene/timeOfDay.ts` |
| Colours | `src/scene/palette.ts` and the top of `src/styles.css` |
| Camera framing and the zoom into the laptop | `src/scene/Experience.tsx` |

### Placing a model

Kenney models face +z, so `Model` takes a turn and a corner position instead
of a raw transform:

```jsx
<Model name="desk" rot={Math.PI / 2} at={[0, 0, 1.2]} />
```

- `rot`: turn about the vertical axis. `Math.PI / 2` faces the room's +x side.
- `at`: where the corner of the rotated footprint sits, as `[x, floorHeight, z]`.

In room coordinates, x runs along the right-hand wall (shelf, TV, door) and z
runs along the left-hand wall (window, desk). Both go from 0 to 2.4.

## Posters

The two posters above the TV can show any image: put the files in
`public/posters/` and set their paths in `POSTER_IMAGES` in `src/content.ts`.
Images are cropped to fit the frame. Until then they show original painted
prints (a cook's flat-lay and a gamepad). Only use artwork you have the rights
to show on a public site.

## The screen clips

- `public/media/tv-loop.mp4`: a 4-second desert racing loop (about 50 KB),
  drawn by `scripts/tv-video.py`.
- `public/media/laptop-loop.mp4`: code being typed in an editor (about 18 KB),
  drawn by `scripts/code-video.py`.

Both scripts use Python + Pillow and ffmpeg. To use your own clip, replace the
file with any short muted MP4; clips loop and start after the room is on
screen. Visitors with reduced motion see a still frame.

## Models and licences

All models are CC0 (public domain), so no attribution is required. Credit is
still nice:

- **Kenney Furniture Kit**: https://kenney.nl/assets/furniture-kit (chair,
  bookcase, books, sofa, TV and cabinet, coffee table, plants)
- **Kenney Mini Characters**: https://kenney.nl/assets/mini-characters (the
  seated figure, `public/models/raj.glb`, "Male C" with its `sit` animation)

The mug, the Xbox, the walls, the window and the sliding glass door are built in
code (`src/scene/Room.tsx`). The desk, laptop, rug, floor lamp, posters, 24-hour
digital clock, coffee steam and screen videos are in `src/scene/Decor.tsx`; the posters are
original art painted in code, and the clock shows the visitor's real time. The two outside views are painted in code too
(`src/scene/timeOfDay.ts`): the window looks out on a distant ridge, and the
glass door opens onto a small walled garden with a lawn, a stone path, flowers
and a citrus tree.

To swap the character, drop another Mini Characters GLB at
`public/models/raj.glb`. Every character in that pack has the same `sit` clip.

The whole model folder is under 0.5 MB, and the 3D code only loads on the room
view.
