import { defineConfig, devices } from '@playwright/test';
import { PLAYER } from './tests/e2e/helpers';

// not 4190: WebKit blocks that one. PW_PORT is for a second run beside the first
const PORT = Number(process.env.PW_PORT ?? 4321);
/** Runs against the finished production build. Graphics are calculated by the processor, so everything takes longer than on a real device. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: process.env.CI ? 240_000 : 90_000,
  expect: { timeout: process.env.CI ? 60_000 : 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'de-DE',
    // nobody is asked for a name first; profile.spec.ts tests that
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: PLAYER.key, value: PLAYER.value }] }] },
    channel: process.env.PW_CHANNEL, // PW_CHANNEL=chrome takes the installed Chrome instead of Playwright's own browser
    // no gpu compositing: with a graphics card in the machine Chrome now and then waits up to a minute to show a finished picture; on GitHub there is none anyway
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1024, height: 576 } }, testIgnore: /mobile/ },
    { name: 'phone', use: { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 }, testMatch: /mobile/ },
  ],
  webServer: { command: `npx vite preview --port ${PORT} --strictPort`, url: `http://localhost:${PORT}/`, reuseExistingServer: !process.env.CI, timeout: 30_000 },
});
