// Takes the README's screens from the running app (npm run dev).
//   npx playwright test -c reel/walk/shots.config.ts        SHOTS_OUT=dir (default docs/media), REEL_SITE=address
//
// On the chain stand-in of the tests, with the film's games (reel/walk/games.json: Polymarket's open games as
// pick.ts took them, pictures and price lines read from Polymarket): the market browser, a match and the
// review of a purchase on a desktop, the market browser and a match on a phone. Live, reading the realm on
// Onyx: the contract page and a market that is final.
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { ADDRESS, connectAdena, enableV2, IMAGE_ORIGIN, MOCK_NOW, MockChain, PRICE_HISTORY_ROUTE } from '../../e2e/support/mockChain';
import { v2Market } from '../../e2e/support/mockV2';

const base = process.env.REEL_SITE || 'http://127.0.0.1:6767/';
const OUT = process.env.SHOTS_OUT || 'docs/media';
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ONYX = { id: 'onyx', chainId: 'onyx-1', chainName: 'Onyx testnet', rpcUrl: 'https://rpc.onyx.testnets.gno.land', indexerUrl: 'https://indexer.onyx.testnets.gno.land/graphql/query',
  realm: 'gno.land/r/nym-sixseven067/markets', realmV2: 'gno.land/r/nym-sixseven067/markets/v2', explorerUrl: 'https://onyx.testnets.gno.land', txExplorerUrl: 'https://gnoscan.io/transactions/details', faucetUrl: 'https://faucet.gno.land' };
// A market that is final on the live realm.
const FINAL_ID = 'nfl-buf-ne-2026-12-06';

// The same games and listing terms as the film (record.spec.ts).
interface Game { id: string; question: string; rules: string; conditionId: string; yesTokenId: string; noTokenId: string; yesLabel: string; noLabel: string; topic: string; tradingEndsAt: number; yesPricePpm: number; noPricePpm: number }
const GAMES = (JSON.parse(readFileSync('reel/walk/games.json', 'utf8')) as { games: Game[] }).games;
const GAME = GAMES[0];
const LEAD = GAMES.find(g => g !== GAME && g.yesLabel !== 'Yes' && g.question.length <= 28) ?? GAMES[1];
const listing = (g: Game, hoursListed: number) => ({
  yesLabel: g.yesLabel, noLabel: g.noLabel, topic: g.topic, rules: g.rules, yesPricePpm: g.yesPricePpm, noPricePpm: g.noPricePpm, escrow: 3_000_000n, reserve: 3_000_000n,
  yesTokenId: g.yesTokenId, noTokenId: g.noTokenId, treasury: 'g1z86xzys5xmsj2etpzmg46q5ymj7rmxkt49uw9q', tradingEndsAt: g.tradingEndsAt, createdAt: MOCK_NOW - hoursListed * 3600, quotedAt: MOCK_NOW - 600,
  history: [{ at: MOCK_NOW - hoursListed * 3600, yesPricePpm: g.yesPricePpm, noPricePpm: g.noPricePpm, version: 1 }],
});

async function standIn(browser: Browser, device: typeof DESKTOP | typeof PHONE) {
  const ctx = await browser.newContext({ ...device, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const chain = new MockChain();
  const v2 = await enableV2(page, chain);
  [LEAD, ...GAMES.filter(g => g !== LEAD)].forEach((g, i) => v2.markets.push(v2Market(g.id, g.question, g.conditionId, ADDRESS, listing(g, 6 + i * 5))));
  await chain.install(page);
  await page.unroute('https://gamma-api.polymarket.com/**');
  await page.unroute(`${IMAGE_ORIGIN}/**`);
  await page.unroute(PRICE_HISTORY_ROUTE);
  return { ctx, page };
}
async function settle(page: Page, ms = 1200) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).every(i => i.complete), undefined, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}
const save = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88 });

test('README screens', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });

  for (const [device, prefix] of [[DESKTOP, 'screen'], [PHONE, 'screen-phone']] as const) {
    const { ctx, page } = await standIn(browser, device);
    await page.goto(`${base}#/markets`);
    await expect(page.locator('.lead')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.lead .chart-line-reference')).toBeVisible({ timeout: 30_000 }).catch(() => {});
    await settle(page);
    await save(page, `${prefix}-markets`);
    await page.goto(`${base}#/market/${GAME.id}`);
    await expect(page.getByRole('heading', { name: GAME.question, level: 1 })).toBeVisible({ timeout: 60_000 });
    // Polymarket's price line beside 67's quote: required on the desktop screen, awaited on the phone.
    const line = expect(page.locator('.chart-line-reference').first()).toBeVisible({ timeout: 30_000 });
    await (device === DESKTOP ? line : line.catch(() => {}));
    await settle(page);
    await save(page, `${prefix}-match`);
    if (device === DESKTOP) {
      // The review of a purchase: what the wallet will be asked to sign.
      await connectAdena(page);
      const ticket = page.getByRole('complementary', { name: 'Take a position', exact: true });
      await ticket.getByLabel('Amount', { exact: true }).fill('2');
      await ticket.getByRole('button', { name: 'Review trade', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Review your position', exact: true })).toBeVisible();
      await page.waitForTimeout(800);
      await save(page, `${prefix}-review`);
    }
    await ctx.close();
  }

  // Live: the realm on Onyx. The node comes and goes, so each page is asked again while it shows its saved read.
  const ctx = await browser.newContext({ ...DESKTOP, reducedMotion: 'reduce' });
  await ctx.addInitScript(config => localStorage.setItem('67.chain.override', config), JSON.stringify(ONYX));
  const page = await ctx.newPage();
  for (const [name, hash, heading] of [['screen-contract', '#/contract', 'One realm, every rule.'], ['screen-result', `#/market/${FINAL_ID}`, 'Bills vs. Patriots']] as const) {
    await page.goto(`${base}${hash}`);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible({ timeout: 60_000 });
    const saved = page.getByText(/Showing block/);
    for (let i = 0; i < 60 && await saved.count(); i++) {
      await page.getByText('Try again', { exact: true }).click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(5000);
    }
    console.log(`${name}: ${await saved.count() ? 'the saved read, with its notice' : 'a live read'}`);
    await settle(page);
    await save(page, name);
  }
  await ctx.close();
});
