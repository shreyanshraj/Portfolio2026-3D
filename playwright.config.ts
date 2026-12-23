import { defineConfig, devices } from '@playwright/test'

// Smoke tests against the production build (npm run build && npm run preview).
export default defineConfig({
  testDir: 'tests',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4173/',
    // software WebGL, so the room renders on CI machines with no GPU
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview -- --port 4173 --strictPort',
      url: 'http://localhost:4173/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    // The same site built with --mode e2e, which adds the published write-up
    // fixture in tests/fixtures/writeups/ (see src/writeups.ts).
    {
      command:
        'npx vite build --mode e2e --outDir dist-e2e --logLevel warn && PRERENDER_MODE=e2e node scripts/prerender-writeups.mjs dist-e2e && npx vite preview --outDir dist-e2e --port 4174 --strictPort',
      url: 'http://localhost:4174/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
