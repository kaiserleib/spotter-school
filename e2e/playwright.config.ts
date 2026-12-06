import { defineConfig, devices } from '@playwright/test';

// Chromium only, with phone emulation. The iPhone descriptor defaults to WebKit, so the
// browser is pinned back to Chromium (viewport, DPR, touch, UA stay).
// E2E_PORT lets parallel worktrees run the suite without reusing each other's server.
const PORT = Number(process.env.E2E_PORT) || 5140;
const CI = !!process.env.CI;
const PERF = /perf\.spec\.ts$/;
const iphone = { ...devices['iPhone 13'], browserName: 'chromium' as const };
// Headless Chromium paces requestAnimationFrame by whatever the host gives it: 60 Hz on
// most machines, 8 to 15 Hz on a Mac whose display is asleep. Uncapped, every run sees
// the same thing: the app's fixed 60 Hz sim in real time, and as many rendered frames as
// the machine can make, which is also what the performance spec measures.
const UNCAPPED = { args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] };
// The phone projects only need it where the host is slow to hand out frames; on a hosted
// runner four uncapped pages would fight over two cores.
const PHONE = CI ? {} : UNCAPPED;

export default defineConfig({
  testDir: '.',
  timeout: CI ? 180_000 : 90_000,
  expect: { timeout: CI ? 15_000 : 5_000 },
  // The specs wait on the app's state, not on wall time, so they can share the machine.
  fullyParallel: true,
  workers: CI ? 2 : 4,
  // A hosted runner can stall for seconds; a real failure fails twice.
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'iphone', testIgnore: PERF, use: { ...iphone, launchOptions: PHONE } },
    {
      name: 'pixel',
      testIgnore: PERF,
      use: { ...devices['Pixel 7'], browserName: 'chromium', launchOptions: PHONE },
    },
    // The performance run wants the machine to itself: it starts once both phone projects
    // have finished (and is skipped if they fail), on the heavier of the two screens.
    {
      name: 'perf',
      testMatch: PERF,
      dependencies: ['iphone', 'pixel'],
      use: { ...iphone, launchOptions: UNCAPPED },
    },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    // Defaults to this config's folder; Vite must run from the project root.
    cwd: '..',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
