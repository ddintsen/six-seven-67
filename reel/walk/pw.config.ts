// Records the walkthrough's screen layer (reel/walk/record.spec.ts).
//   npm run dev; npx playwright test -c reel/walk/pw.config.ts
// REEL_BROWSER is the browser's path, or "chrome" for the installed Chrome. WALK_RESULTS is Playwright's own folder.
import { defineConfig } from '@playwright/test';
import { readFileSync } from 'node:fs';
// The stand-in's clock is the hour the games were picked (reel/walk/pick.ts), so the dates on screen are real ones.
process.env.MOCK_NOW ||= String((JSON.parse(readFileSync('reel/walk/games.json', 'utf8')) as { pickedAt: number }).pickedAt);
const browser = process.env.REEL_BROWSER === 'chrome' ? { channel: 'chrome' } : { launchOptions: { executablePath: process.env.REEL_BROWSER || '/opt/pw-browsers/chromium' } };
export default defineConfig({
  testDir: '.', testMatch: 'record.spec.ts', reporter: [['line']], workers: 1, outputDir: process.env.WALK_RESULTS || '/tmp/67-walk-results', timeout: 1_800_000,
  projects: [{ name: 'chromium', use: { browserName: 'chromium', actionTimeout: 30_000, ...browser } }],
});
