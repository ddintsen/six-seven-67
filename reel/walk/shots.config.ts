// Takes the README's screens (reel/walk/shots.spec.ts).
//   npm run dev; npx playwright test -c reel/walk/shots.config.ts
import { defineConfig } from '@playwright/test';
import { readFileSync } from 'node:fs';
// The stand-in's clock is the hour the games were picked (reel/walk/pick.ts), as in the film.
process.env.MOCK_NOW ||= String((JSON.parse(readFileSync('reel/walk/games.json', 'utf8')) as { pickedAt: number }).pickedAt);
const browser = process.env.REEL_BROWSER === 'chrome' ? { channel: 'chrome' } : process.env.REEL_BROWSER ? { launchOptions: { executablePath: process.env.REEL_BROWSER } } : {};
export default defineConfig({
  testDir: '.', testMatch: 'shots.spec.ts', reporter: [['line']], workers: 1, outputDir: process.env.WALK_RESULTS || '/tmp/67-walk-results', timeout: 600_000,
  projects: [{ name: 'chromium', use: { browserName: 'chromium', actionTimeout: 30_000, ...browser } }],
});
